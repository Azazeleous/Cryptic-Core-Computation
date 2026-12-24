import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  GAIA_NODE_ID,
  AESSS_LEDGER_CHECKPOINT,
  gaiaNodeIdentity,
} from '../src/services/gaiaNodeIdentity.ts';
import { vfs } from '../src/services/vfsService.ts';
import { parseCommandLine } from '../src/services/commandParser.ts';

describe('GAIA Node Identity & Æẞ§S LEDGER Anchor', () => {
  it('stores the canonical GAIA Node ID and Æẞ§S LEDGER head checkpoint', () => {
    assert.equal(GAIA_NODE_ID, '89bb97e5-3a20-44b9-ac1b-79bbf7f84b6d');
    assert.equal(AESSS_LEDGER_CHECKPOINT.ok, true);
    assert.equal(AESSS_LEDGER_CHECKPOINT.entries, 2);
    assert.equal(
      AESSS_LEDGER_CHECKPOINT.head,
      '611af285acad630bd1e43f2156d01b06c2ad21276ebd4d12ec0bf05f2f3ad734'
    );
    assert.deepEqual(AESSS_LEDGER_CHECKPOINT.errors, []);

    assert.equal(gaiaNodeIdentity.verifyHeadDigestFormat(), true);
    assert.match(gaiaNodeIdentity.formatCliReport(), /89bb97e5-3a20-44b9-ac1b-79bbf7f84b6d/);
    assert.match(gaiaNodeIdentity.formatCliReport(), /Æẞ§S LEDGER/);
  });

  it('exposes /root/gaia_node_identity.json in VFS and parses gaianode/ledger commands', () => {
    const raw = vfs.readFile('/root', 'gaia_node_identity.json');
    const parsedJson = JSON.parse(raw);
    assert.equal(parsedJson.gaiaNodeId, '89bb97e5-3a20-44b9-ac1b-79bbf7f84b6d');
    assert.equal(parsedJson.ledger.head, '611af285acad630bd1e43f2156d01b06c2ad21276ebd4d12ec0bf05f2f3ad734');

    const cmd = parseCommandLine('gaianode');
    assert.equal(cmd.pipelines[0]?.stages[0]?.canonicalCommand, 'gaianode');
    assert.equal(cmd.pipelines[0]?.stages[0]?.category, 'system_function');
  });
});
