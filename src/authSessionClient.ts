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
}

class GaiaAuthSessionManager {
  private token: string | null = null;
  private state: GaiaAuthState = {
    authenticated: false,
    subject: null,
    authMethod: null,
    expiresAt: null,
    passcodeRequired: false,
    lastError: null,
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
      return null;
    }
    return this.token;
  }

  public getState(): GaiaAuthState {
    return { ...this.state };
  }

  public getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const tok = this.getToken();
    return tok ? { ...extra, Authorization: `Bearer ${tok}` } : { ...extra };
  }

  public async refreshStatus(): Promise<GaiaAuthState> {
    try {
      const res = await fetch('/v1/auth/status', {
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
    this.emit();
    return this.getState();
  }

  public async authenticateWithGoogleToken(accessToken: string): Promise<GaiaAuthState> {
    const res = await fetch('/v1/auth/session', {
      method: 'POST',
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
    this.emit();
  }
}

export const gaiaAuthSession = new GaiaAuthSessionManager();

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__gaiaAuthSession = gaiaAuthSession;
  void gaiaAuthSession.refreshStatus();
}
