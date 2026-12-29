/**
 * ============================================================================
 * THE OASIS — ALL 30 DEDICATED POOL FOLDERS BARREL (MAX-DIFFICULTY ORDERED)
 * ============================================================================
 * Every single one of the 30 live pools & solo mainnets is explicitly imported
 * from its dedicated source-linked folder (src/oasis/pools/01_... to 30_...).
 */
import type { OasisPoolModuleDefinition } from '../core/oasisTypes.ts';
import { poolModule as oasisPool_01_ckpool_solo_global } from './01_ckpool-solo-global/index.ts';
import { poolModule as oasisPool_02_ckpool_solo_eu } from './02_ckpool-solo-eu/index.ts';
import { poolModule as oasisPool_03_public_pool_solo } from './03_public-pool-solo/index.ts';
import { poolModule as oasisPool_04_ocean_xyz } from './04_ocean-xyz/index.ts';
import { poolModule as oasisPool_05_braiins_pool } from './05_braiins-pool/index.ts';
import { poolModule as oasisPool_06_foundry_usa } from './06_foundry-usa/index.ts';
import { poolModule as oasisPool_07_antpool_btc } from './07_antpool-btc/index.ts';
import { poolModule as oasisPool_08_f2pool_btc } from './08_f2pool-btc/index.ts';
import { poolModule as oasisPool_09_viabtc_btc } from './09_viabtc-btc/index.ts';
import { poolModule as oasisPool_10_powerpool_sha256_eu } from './10_powerpool-sha256-eu/index.ts';
import { poolModule as oasisPool_11_minepoolis_sha256 } from './11_minepoolis-sha256/index.ts';
import { poolModule as oasisPool_12_zpool_sha256 } from './12_zpool-sha256/index.ts';
import { poolModule as oasisPool_13_nicehash_sha256 } from './13_nicehash-sha256/index.ts';
import { poolModule as oasisPool_14_nanopool_randomx } from './14_nanopool-randomx/index.ts';
import { poolModule as oasisPool_15_kryptex_randomx } from './15_kryptex-randomx/index.ts';
import { poolModule as oasisPool_16_minepoolis_randomx } from './16_minepoolis-randomx/index.ts';
import { poolModule as oasisPool_17_supportxmr_randomx } from './17_supportxmr-randomx/index.ts';
import { poolModule as oasisPool_18_hashvault_randomx } from './18_hashvault-randomx/index.ts';
import { poolModule as oasisPool_19_luxor_randomx } from './19_luxor-randomx/index.ts';
import { poolModule as oasisPool_20_nicehash_randomx } from './20_nicehash-randomx/index.ts';
import { poolModule as oasisPool_21_2miners_kaspa } from './21_2miners-kaspa/index.ts';
import { poolModule as oasisPool_22_viabtc_kaspa } from './22_viabtc-kaspa/index.ts';
import { poolModule as oasisPool_23_k1pool_kaspa } from './23_k1pool-kaspa/index.ts';
import { poolModule as oasisPool_24_kaspa_pool_org } from './24_kaspa-pool-org/index.ts';
import { poolModule as oasisPool_25_nicehash_kheavyhash } from './25_nicehash-kheavyhash/index.ts';
import { poolModule as oasisPool_26_viabtc_scrypt } from './26_viabtc-scrypt/index.ts';
import { poolModule as oasisPool_27_f2pool_scrypt_na } from './27_f2pool-scrypt-na/index.ts';
import { poolModule as oasisPool_28_powerpool_scrypt_eu } from './28_powerpool-scrypt-eu/index.ts';
import { poolModule as oasisPool_29_zpool_scrypt } from './29_zpool-scrypt/index.ts';
import { poolModule as oasisPool_30_nicehash_scrypt } from './30_nicehash-scrypt/index.ts';

export const ALL_30_OASIS_POOL_MODULES: readonly OasisPoolModuleDefinition[] = [
  oasisPool_01_ckpool_solo_global,
  oasisPool_02_ckpool_solo_eu,
  oasisPool_03_public_pool_solo,
  oasisPool_04_ocean_xyz,
  oasisPool_05_braiins_pool,
  oasisPool_06_foundry_usa,
  oasisPool_07_antpool_btc,
  oasisPool_08_f2pool_btc,
  oasisPool_09_viabtc_btc,
  oasisPool_10_powerpool_sha256_eu,
  oasisPool_11_minepoolis_sha256,
  oasisPool_12_zpool_sha256,
  oasisPool_13_nicehash_sha256,
  oasisPool_14_nanopool_randomx,
  oasisPool_15_kryptex_randomx,
  oasisPool_16_minepoolis_randomx,
  oasisPool_17_supportxmr_randomx,
  oasisPool_18_hashvault_randomx,
  oasisPool_19_luxor_randomx,
  oasisPool_20_nicehash_randomx,
  oasisPool_21_2miners_kaspa,
  oasisPool_22_viabtc_kaspa,
  oasisPool_23_k1pool_kaspa,
  oasisPool_24_kaspa_pool_org,
  oasisPool_25_nicehash_kheavyhash,
  oasisPool_26_viabtc_scrypt,
  oasisPool_27_f2pool_scrypt_na,
  oasisPool_28_powerpool_scrypt_eu,
  oasisPool_29_zpool_scrypt,
  oasisPool_30_nicehash_scrypt,
];
