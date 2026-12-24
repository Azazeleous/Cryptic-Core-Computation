/**
 * GAIA Node Identity & Æẞ§S LEDGER Anchor Registry
 *
 * Canonical node UUID and cryptographic Æẞ§S LEDGER head checkpoint
 * preserved for downstream mesh verification, telemetry, and integrity audits.
 */

export const GAIA_NODE_ID = '89bb97e5-3a20-44b9-ac1b-79bbf7f84b6d' as const;

export interface AesssLedgerCheckpoint {
  ok: boolean;
  entries: number;
  head: string;
  errors: string[];
}

export const AESSS_LEDGER_CHECKPOINT: Readonly<AesssLedgerCheckpoint> = Object.freeze({
  ok: true,
  entries: 2,
  head: '611af285acad630bd1e43f2156d01b06c2ad21276ebd4d12ec0bf05f2f3ad734',
  errors: [],
});

export interface GaiaNodeIdentitySnapshot {
  nodeId: string;
  ledgerLabel: 'Æẞ§S LEDGER';
  ledger: AesssLedgerCheckpoint;
  headShort: string;
  nodeShort: string;
}

class GaiaNodeIdentityRegistry {
  private nodeId: string = GAIA_NODE_ID;
  private ledger: AesssLedgerCheckpoint = {
    ok: AESSS_LEDGER_CHECKPOINT.ok,
    entries: AESSS_LEDGER_CHECKPOINT.entries,
    head: AESSS_LEDGER_CHECKPOINT.head,
    errors: [...AESSS_LEDGER_CHECKPOINT.errors],
  };

  public getNodeId(): string {
    return this.nodeId;
  }

  public getLedger(): AesssLedgerCheckpoint {
    return {
      ok: this.ledger.ok,
      entries: this.ledger.entries,
      head: this.ledger.head,
      errors: [...this.ledger.errors],
    };
  }

  public getSnapshot(): GaiaNodeIdentitySnapshot {
    return {
      nodeId: this.nodeId,
      ledgerLabel: 'Æẞ§S LEDGER',
      ledger: this.getLedger(),
      headShort: `${this.ledger.head.slice(0, 10)}...${this.ledger.head.slice(-8)}`,
      nodeShort: `${this.nodeId.slice(0, 8)}...${this.nodeId.slice(-6)}`,
    };
  }

  public updateLedgerCheckpoint(patch: Partial<AesssLedgerCheckpoint>): AesssLedgerCheckpoint {
    this.ledger = {
      ok: patch.ok ?? this.ledger.ok,
      entries: patch.entries ?? this.ledger.entries,
      head: patch.head ?? this.ledger.head,
      errors: patch.errors ? [...patch.errors] : [...this.ledger.errors],
    };
    return this.getLedger();
  }

  public verifyHeadDigestFormat(head: string = this.ledger.head): boolean {
    return /^[0-9a-f]{64}$/i.test(head);
  }

  public formatCliReport(): string {
    return [
      `GAIA Node ID`,
      `${this.nodeId}`,
      `Æẞ§S LEDGER`,
      JSON.stringify(this.getLedger(), null, 2),
    ].join('\n');
  }
}

export const gaiaNodeIdentity = new GaiaNodeIdentityRegistry();
