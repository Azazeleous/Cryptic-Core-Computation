/**
 * In-Memory Session Authentication Manager for /ai/* and /ai/live WebSocket routes.
 * Token is held strictly in JavaScript memory (never written to localStorage or sessionStorage).
 */

export interface GaiaAuthState {
  authenticated: boolean;
  subject: string | null;
  email?: string | null;
  authMethod: 'PASSCODE' | 'JSON_CREDENTIALS' | 'GOOGLE_OAUTH' | 'GITHUB_OAUTH' | 'OPERATOR_PREVIEW' | null;
  expiresAt: number | null;
  passcodeRequired: boolean;
  lastError: string | null;
  runtimeTokenId?: string | null;
  runtimeTokenExpiresAt?: number | null;
  maskingGateActive?: boolean;
  aiReachable?: boolean;
}

class GaiaAuthSessionManager {
  private token: string | null = null;
  private runtimeToken: string | null = null;
  private runtimeTokenId: string | null = null;
  private runtimeTokenExpiresAt: number | null = null;
  private maskingGateActive = false;
  private state: GaiaAuthState = {
    authenticated: false,
    subject: null,
    authMethod: null,
    expiresAt: null,
    passcodeRequired: false,
    lastError: null,
    runtimeTokenId: null,
    runtimeTokenExpiresAt: null,
    maskingGateActive: false,
    aiReachable: true,
  };

  private emit(): void {
    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).__gaiaAuthState = { ...this.state };
      window.dispatchEvent(new CustomEvent('gaia-auth-session-changed', { detail: { ...this.state } }));
    }
  }

  public getToken(): string | null {
    if (this.state.expiresAt && Date.now() >= this.state.expiresAt) {
      this.signOut('Session expired');
      return this.getRuntimeToken();
    }
    return this.token || this.getRuntimeToken();
  }

  public getRuntimeToken(): string | null {
    if (this.maskingGateActive) return null;
    if (this.runtimeTokenExpiresAt && Date.now() >= this.runtimeTokenExpiresAt) {
      this.runtimeToken = null;
      this.runtimeTokenId = null;
      this.runtimeTokenExpiresAt = null;
      return null;
    }
    return this.runtimeToken;
  }

  public setRuntimeToken(token: string, tokenId: string, expiresAt: number): void {
    this.runtimeToken = token;
    this.runtimeTokenId = tokenId;
    this.runtimeTokenExpiresAt = expiresAt;
    this.maskingGateActive = false;
    this.state = {
      ...this.state,
      runtimeTokenId: tokenId,
      runtimeTokenExpiresAt: expiresAt,
      maskingGateActive: false,
      aiReachable: true,
    };
    this.emit();
  }

  public async ensureRuntimeToken(forceRefresh = false): Promise<string | null> {
    if (!forceRefresh) {
      const existing = this.getRuntimeToken();
      if (existing) return existing;
    }
    try {
      const res = await fetch('/api/ai/runtime-token/issue', {
        method: 'POST',
        credentials: 'include',
        headers: this.token
          ? { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` }
          : { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: this.state.email || this.state.subject || 'gaia-in-app-runtime',
          triggerSource: 'AUTO_IN_APP_RUNTIME',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        tokenId?: string;
        expiresAt?: number;
        code?: string;
        maskingGateActive?: boolean;
        error?: string;
      };
      if (res.status === 423 || data.code === 'MASKING_GATE_ACTIVE' || data.maskingGateActive) {
        this.maskingGateActive = true;
        this.runtimeToken = null;
        this.state = {
          ...this.state,
          maskingGateActive: true,
          aiReachable: false,
          lastError: data.error || 'Masking Gate segment active.',
        };
        this.emit();
        return null;
      }
      if (res.ok && data.ok && data.token && data.tokenId) {
        this.setRuntimeToken(data.token, data.tokenId, data.expiresAt || Date.now() + 4 * 3600 * 1000);
        return data.token;
      }
    } catch {
      // non-fatal; server also auto-issues runtime token on same-origin AI calls outside Masking Gate
    }
    return this.getRuntimeToken();
  }

  public getState(): GaiaAuthState {
    return { ...this.state };
  }

  public getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    const rt = this.getRuntimeToken();
    const sessionTok = this.token && (!this.state.expiresAt || Date.now() < this.state.expiresAt) ? this.token : null;
    if (rt) {
      headers['X-AI-Runtime-Token'] = rt;
    }
    if (sessionTok) {
      headers.Authorization = `Bearer ${sessionTok}`;
    } else if (rt) {
      headers.Authorization = `Bearer ${rt}`;
    }
    return headers;
  }

  public async persistCurrentSession(extra?: {
    googleAccessToken?: string;
    email?: string | null;
    name?: string | null;
    accountId?: string;
  }): Promise<void> {
    try {
      const res = await fetch('/api/auth/session/persist', {
        method: 'POST',
        credentials: 'include',
        headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          ...(extra?.googleAccessToken ? { googleAccessToken: extra.googleAccessToken } : {}),
          ...(extra?.email ? { email: extra.email } : {}),
          ...(extra?.name ? { name: extra.name } : {}),
          ...(extra?.accountId ? { accountId: extra.accountId } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        aiSessionToken?: string;
        aiSessionExpiresAt?: number;
      };
      if (res.ok && data.ok && data.aiSessionToken) {
        this.token = data.aiSessionToken;
        if (data.aiSessionExpiresAt) {
          this.state.expiresAt = data.aiSessionExpiresAt;
        }
      }
    } catch {
      // non-fatal; existing in-memory token remains active
    }
  }

  public async refreshStatus(): Promise<GaiaAuthState> {
    try {
      // 1. First restore any persistent HttpOnly cookie session surviving browser refresh or server restart
      const persistRes = await fetch('/api/auth/session/status', {
        credentials: 'include',
      });
      const persistData = (await persistRes.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        aiSessionToken?: string;
        aiSessionExpiresAt?: number;
        session?: {
          subject?: string;
          email?: string | null;
          provider?: string;
        } | null;
      };
      if (persistRes.ok && persistData.ok && persistData.authenticated && persistData.aiSessionToken && persistData.session) {
        this.token = persistData.aiSessionToken;
        const prov = persistData.session.provider;
        const mappedMethod: GaiaAuthState['authMethod'] =
          prov === 'GITHUB_OAUTH'
            ? 'GITHUB_OAUTH'
            : prov === 'GOOGLE_OAUTH' || prov === 'FIREBASE_GOOGLE'
              ? 'GOOGLE_OAUTH'
              : 'OPERATOR_PREVIEW';
        this.state = {
          authenticated: true,
          subject: persistData.session.subject || persistData.session.email || 'Operator',
          email: persistData.session.email ?? null,
          authMethod: mappedMethod,
          expiresAt: persistData.aiSessionExpiresAt || Date.now() + 12 * 3600 * 1000,
          passcodeRequired: false,
          lastError: null,
        };
        this.emit();
        return this.getState();
      }

      const res = await fetch('/v1/auth/status', {
        credentials: 'include',
        headers: this.getAuthHeaders(),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        subject?: string | null;
        authMethod?: GaiaAuthState['authMethod'];
        expiresAt?: number | null;
        passcodeRequired?: boolean;
      };
      this.state = {
        authenticated: Boolean(data.authenticated && this.token),
        subject: data.authenticated ? data.subject || this.state.subject : null,
        authMethod: data.authenticated ? data.authMethod || this.state.authMethod : null,
        expiresAt: data.authenticated ? data.expiresAt ?? this.state.expiresAt : null,
        passcodeRequired: Boolean(data.passcodeRequired),
        lastError: null,
      };
    } catch (err) {
      this.state.lastError = err instanceof Error ? err.message : 'Unable to check auth status';
    }
    this.emit();
    return this.getState();
  }

  public async authenticateOperatorPreview(operatorName = 'operator@gaia', passcode = ''): Promise<GaiaAuthState> {
    const body = passcode
      ? { mode: 'passcode', passcode, operatorName }
      : { mode: 'passcode', confirmOperatorClaim: true, operatorName };
    const res = await fetch('/v1/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      subject?: string;
      authMethod?: GaiaAuthState['authMethod'];
      expiresAt?: number;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      this.state.lastError = data.error || `Sign-in rejected (HTTP ${res.status})`;
      this.emit();
      throw new Error(this.state.lastError);
    }
    this.token = data.token;
    this.state = {
      ...this.state,
      authenticated: true,
      subject: data.subject || operatorName,
      authMethod: data.authMethod || 'OPERATOR_PREVIEW',
      expiresAt: data.expiresAt || Date.now() + 12 * 3600 * 1000,
      lastError: null,
    };
    void this.persistCurrentSession({ name: this.state.subject });
    this.emit();
    return this.getState();
  }

  public async authenticateJsonCredentials(name: string, email: string, passcode: string): Promise<GaiaAuthState> {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName || !cleanEmail || !passcode) {
      this.state.lastError = 'All three lines (Name, Email, Passcode) are required.';
      this.emit();
      throw new Error(this.state.lastError);
    }
    const res = await fetch('/v1/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'json_credentials',
        name: cleanName,
        email: cleanEmail,
        passcode,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      subject?: string;
      email?: string;
      authMethod?: GaiaAuthState['authMethod'];
      expiresAt?: number;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      this.state.lastError = data.error || `Sign-in rejected (HTTP ${res.status})`;
      this.emit();
      throw new Error(this.state.lastError);
    }
    this.token = data.token;
    this.state = {
      ...this.state,
      authenticated: true,
      subject: data.subject || cleanName,
      email: data.email || cleanEmail,
      authMethod: data.authMethod || 'JSON_CREDENTIALS',
      expiresAt: data.expiresAt || Date.now() + 24 * 3600 * 1000,
      lastError: null,
    };
    void this.persistCurrentSession({ name: this.state.subject, email: this.state.email });
    this.emit();
    return this.getState();
  }

  public async authenticateWithGoogleToken(accessToken: string): Promise<GaiaAuthState> {
    const res = await fetch('/v1/auth/session', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'google_oauth', accessToken }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      subject?: string;
      email?: string | null;
      authMethod?: GaiaAuthState['authMethod'];
      expiresAt?: number;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      this.state.lastError = data.error || `Google OAuth session failed (HTTP ${res.status})`;
      this.emit();
      throw new Error(this.state.lastError);
    }
    this.token = data.token;
    this.state = {
      ...this.state,
      authenticated: true,
      subject: data.subject || 'Google User',
      email: data.email ?? null,
      authMethod: 'GOOGLE_OAUTH',
      expiresAt: data.expiresAt || Date.now() + 12 * 3600 * 1000,
      lastError: null,
    };
    void this.persistCurrentSession({ googleAccessToken: accessToken, email: this.state.email, name: this.state.subject });
    this.emit();
    return this.getState();
  }

  public async verifyAndSaveGoogleAccount(accessToken: string): Promise<{
    state: GaiaAuthState;
    account?: unknown;
    httpsVerification?: unknown;
  }> {
    const res = await fetch('/api/accounts/google/verify', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessToken }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      subject?: string;
      email?: string | null;
      expiresAt?: number;
      account?: unknown;
      httpsVerification?: unknown;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      this.state.lastError = data.error || `Google HTTPS verification failed (HTTP ${res.status})`;
      this.emit();
      throw new Error(this.state.lastError);
    }
    this.token = data.token;
    this.state = {
      ...this.state,
      authenticated: true,
      subject: data.subject || 'Google User',
      email: data.email ?? null,
      authMethod: 'GOOGLE_OAUTH',
      expiresAt: data.expiresAt || Date.now() + 24 * 3600 * 1000,
      lastError: null,
    };
    this.emit();
    return {
      state: this.getState(),
      account: data.account,
      httpsVerification: data.httpsVerification,
    };
  }

  public async authenticateWithGithubSession(): Promise<GaiaAuthState> {
    const res = await fetch('/v1/auth/session', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'github_session' }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      subject?: string;
      email?: string | null;
      authMethod?: GaiaAuthState['authMethod'];
      expiresAt?: number;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      this.state.lastError = data.error || `GitHub session exchange failed (HTTP ${res.status})`;
      this.emit();
      throw new Error(this.state.lastError);
    }
    this.token = data.token;
    this.state = {
      ...this.state,
      authenticated: true,
      subject: data.subject || 'GitHub Operator',
      email: data.email ?? null,
      authMethod: 'GITHUB_OAUTH',
      expiresAt: data.expiresAt || Date.now() + 24 * 3600 * 1000,
      lastError: null,
    };
    this.emit();
    return this.getState();
  }

  public async authenticateWithGithubCliToken(githubToken: string): Promise<GaiaAuthState> {
    const clean = githubToken.trim();
    if (clean.length < 16) {
      this.state.lastError = 'Enter a valid GitHub access token (16+ characters).';
      this.emit();
      throw new Error(this.state.lastError);
    }
    const res = await fetch('/api/auth/github/cli-login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: clean }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      subject?: string;
      email?: string | null;
      githubLogin?: string;
      expiresAt?: number;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      this.state.lastError = data.error || `GitHub HTTPS login failed (HTTP ${res.status})`;
      this.emit();
      throw new Error(this.state.lastError);
    }
    this.token = data.token;
    this.state = {
      ...this.state,
      authenticated: true,
      subject: data.subject || (data.githubLogin ? `@${data.githubLogin}` : 'GitHub Operator'),
      email: data.email ?? null,
      authMethod: 'GITHUB_OAUTH',
      expiresAt: data.expiresAt || Date.now() + 24 * 60 * 60 * 1000,
      lastError: null,
    };
    this.emit();
    return this.getState();
  }

  public signOut(reason: string | null = null): void {
    this.token = null;
    this.state = {
      ...this.state,
      authenticated: false,
      subject: null,
      email: null,
      authMethod: null,
      expiresAt: null,
      lastError: reason,
    };
    if (reason !== 'Session expired' && typeof fetch === 'function') {
      void fetch('/api/auth/session/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    }
    this.emit();
  }
}

export const gaiaAuthSession = new GaiaAuthSessionManager();

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__gaiaAuthSession = gaiaAuthSession;
  void gaiaAuthSession.refreshStatus();
  void gaiaAuthSession.ensureRuntimeToken();
}
