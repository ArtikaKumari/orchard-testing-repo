#!/usr/bin/env node
/**
 * Seed fact-queries from YAML files
 *
 * Usage:
 *   node scripts/seed_fact_queries.js [yaml-file-or-directory]
 *
 * If a directory is given, seeds all .yaml files found recursively within it.
 * If no argument given, seeds all sections from ../Sections/
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import yaml from 'js-yaml';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://orchard:orchard@localhost:5432/orchard'
});

async function seedFromYaml(yamlPath) {
  console.log(`Reading: ${yamlPath}`);

  const content = fs.readFileSync(yamlPath, 'utf8');
  const queries = yaml.load(content);

  if (!Array.isArray(queries)) {
    throw new Error('YAML must be an array of fact-query definitions');
  }

  console.log(`Found ${queries.length} queries`);

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    for (const q of queries) {
      // Validate required fields
      const required = ['section_code', 'query_code', 'display_order', 'question', 'search_terms', 'prompt_template'];
      for (const field of required) {
        if (!q[field]) {
          throw new Error(`Missing required field '${field}' in query ${q.query_code || 'unknown'}`);
        }
      }

      // Upsert query
      const sql = `
        INSERT INTO fact_queries (
          section_code, query_code, display_order, question,
          search_terms, prompt_template, output_guidance, active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, true)
        ON CONFLICT (section_code, query_code)
        DO UPDATE SET
          display_order = EXCLUDED.display_order,
          question = EXCLUDED.question,
          search_terms = EXCLUDED.search_terms,
          prompt_template = EXCLUDED.prompt_template,
          output_guidance = EXCLUDED.output_guidance,
          active = true,
          updated_at = NOW()
        RETURNING id, query_code
      `;

      const result = await client.query(sql, [
        q.section_code,
        q.query_code,
        q.display_order,
        q.question,
        JSON.stringify(q.search_terms),
        q.prompt_template,
        q.output_guidance || null
      ]);

      console.log(`  ✓ ${q.query_code} (${result.rows[0].id})`);
    }

    // Deactivate any queries not in this file for this section
    const sectionCode = queries[0]?.section_code;
    if (sectionCode) {
      const queryCodes = queries.map(q => q.query_code);
      const deactivateResult = await client.query(`
        UPDATE fact_queries
        SET active = false, updated_at = NOW()
        WHERE section_code = $1
          AND query_code != ALL($2)
          AND active = true
        RETURNING query_code
      `, [sectionCode, queryCodes]);

      if (deactivateResult.rowCount > 0) {
        console.log(`\nDeactivated ${deactivateResult.rowCount} old queries:`);
        deactivateResult.rows.forEach(r => console.log(`  ✗ ${r.query_code}`));
      }
    }

    await client.query('COMMIT');
    console.log(`\n✓ Seeded ${queries.length} queries for section '${sectionCode}'`);

  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function findYamlFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...findYamlFiles(full));
    } else if (entry.name.endsWith('.yaml') || entry.name.endsWith('.yml')) {
      files.push(full);
    }
  }
  return files.sort();
}

async function main() {
  const target = process.argv[2] || path.join(__dirname, '../../Sections');

  if (!fs.existsSync(target)) {
    console.error(`Not found: ${target}`);
    process.exit(1);
  }

  const stat = fs.statSync(target);
  const yamlFiles = stat.isDirectory() ? findYamlFiles(target) : [target];

  if (yamlFiles.length === 0) {
    console.error('No YAML files found');
    process.exit(1);
  }

  console.log(`Found ${yamlFiles.length} YAML file(s) to seed\n`);

  try {
    for (const yamlPath of yamlFiles) {
      await seedFromYaml(yamlPath);
      console.log('');
    }
    console.log(`Done — seeded ${yamlFiles.length} section(s)`);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
