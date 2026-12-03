import 'dotenv/config';
import mongoose from 'mongoose';
import { verifyConnectivityAndModels } from './modelVerifier.ts';

/**
 * EcoGuardian CLI Verification Script:
 * Verifies initial database connectivity (MongoDB Atlas + fallback persistence readiness)
 * and audits all 11 Mongoose models against expected collection schemas, field types,
 * required constraints, enums, unique/compound indexes, and persisted document validity.
 *
 * Usage:
 *   npm run verify:models
 *   npm run verify:models -- --json
 *   npm run verify:models -- --sync-indexes
 *   npm run verify:models -- --strict-atlas
 */
async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const jsonOutput = args.has('--json');
  const syncAtlasIndexes = args.has('--sync-indexes');
  const strictAtlas = args.has('--strict-atlas');

  const report = await verifyConnectivityAndModels({ syncAtlasIndexes });

  if (jsonOutput) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('========================================================================');
    console.log(' ECOGUARDIAN — MONGOOSE MODEL, FIELD, INDEX & CONNECTIVITY AUDIT');
    console.log('========================================================================');
    console.log(` Checked At          : ${report.connectivity.checkedAt}`);
    console.log(` MONGODB_URI Target  : ${report.connectivity.redactedTarget}`);
    console.log(
      ` URI Scheme Valid    : ${report.connectivity.uriConfigured ? (report.connectivity.uriSchemeValid ? 'YES' : 'NO') : 'N/A (not set)'}`
    );
    console.log(` Active Storage Mode : ${report.connectivity.activeMode}`);
    console.log(` Mongoose ReadyState : ${report.connectivity.readyStateLabel}`);
    console.log(
      ` Atlas Wire Ping     : ${
        report.connectivity.atlasPingOk === null
          ? 'N/A (fallback mode)'
          : report.connectivity.atlasPingOk
            ? 'PASS (ok: 1)'
            : 'FAIL'
      }`
    );
    console.log(` Handshake Latency   : ${report.connectivity.connectionLatencyMs} ms`);
    console.log(
      ` Fallback Store I/O  : ${report.connectivity.fallbackStoreAccessible ? 'READY' : 'UNAVAILABLE'} (${report.connectivity.fallbackStorePath})`
    );
    console.log(` Connectivity Note   : ${report.connectivity.diagnosticMessage}`);
    console.log('------------------------------------------------------------------------');
    console.log(
      ` COLLECTION SCHEMA & INDEX AUDIT (${report.summary.totalModelsExpected} MONGOOSE MODELS)`
    );
    console.log('------------------------------------------------------------------------');

    for (const m of report.models) {
      const statusTag = m.passed ? '[PASS]' : '[FAIL]';
      console.log(
        ` ${statusTag} ${m.modelName.padEnd(23)} -> collection "${m.mongoCollectionName.padEnd(
          25
        )}" | fields: ${String(m.verifiedFieldCount).padStart(2)}/${String(
          m.expectedFieldCount
        ).padStart(2)} | indexes: ${m.declaredIndexCount} (expected ${
          m.expectedIndexCount
        }) | docs: ${m.storedDocumentCount}`
      );

      for (const f of m.missingFields) {
        console.log(`        ! Missing field             : ${f}`);
      }
      for (const tm of m.typeMismatches) {
        console.log(`        ! Field type mismatch       : ${tm}`);
      }
      for (const rm of m.requiredMismatches) {
        console.log(`        ! Required flag mismatch    : ${rm}`);
      }
      for (const em of m.enumMismatches) {
        console.log(`        ! Enum definition mismatch  : ${em}`);
      }
      for (const mi of m.missingIndexes) {
        console.log(`        ! Missing schema index      : ${mi}`);
      }
      for (const ui of m.uniqueConstraintIssues) {
        console.log(`        ! Unique index issue        : ${ui}`);
      }
      for (const di of m.duplicateIndexes) {
        console.log(`        ! Duplicate index issue     : ${di}`);
      }
      for (const ri of m.remoteAtlasIndexIssues) {
        console.log(`        ! Live Atlas index issue    : ${ri}`);
      }
      for (const docErr of m.invalidStoredDocuments) {
        console.log(`        ! Stored document invalid   : ${docErr}`);
      }
    }

    console.log('------------------------------------------------------------------------');
    console.log(
      ` Models Verified     : ${report.summary.totalModelsVerified}/${report.summary.totalModelsExpected}`
    );
    console.log(
      ` Fields Checked      : ${report.summary.totalFieldsChecked} (Missing: ${report.summary.totalMissingFields}, Constraint Issues: ${report.summary.totalFieldConstraintIssues})`
    );
    console.log(
      ` Indexes Checked     : ${report.summary.totalIndexesChecked} (Index Issues: ${report.summary.totalIndexIssues})`
    );
    console.log(
      ` Stored Docs Invalid : ${report.summary.totalInvalidStoredDocuments}`
    );
    console.log('========================================================================');

    if (strictAtlas && report.connectivity.activeMode !== 'mongodb_atlas') {
      console.log(
        ' RESULT: FAILED (--strict-atlas requires active MongoDB Atlas connection).'
      );
    } else if (report.summary.allModelsValid) {
      console.log(
        ` RESULT: ALL ${report.summary.totalModelsExpected} MONGOOSE MODELS, FIELDS & INDEXES VERIFIED CLEANLY.`
      );
    } else {
      console.log(' RESULT: DISCREPANCIES DETECTED — REVIEW REPORTED ITEMS ABOVE.');
    }
    console.log('========================================================================');
  }

  await mongoose.disconnect().catch(() => {});

  const failed =
    !report.summary.allModelsValid ||
    (strictAtlas && report.connectivity.activeMode !== 'mongodb_atlas');
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.log('[EcoGuardian Model Verifier] Fatal execution error:', String(err?.message || err));
  process.exit(1);
});
