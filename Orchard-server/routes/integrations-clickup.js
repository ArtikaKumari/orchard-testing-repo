import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

function pickFirst(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
}

function normaliseDate(input) {
  if (!input) return null;
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString().slice(0, 10);
}

async function findOrganisation(organisationRef) {
  if (!organisationRef) return null;
  const lookupValue = organisationRef.trim().toLowerCase();
  const result = await pool.query(
    `SELECT id, slug, display_name AS "displayName"
       FROM organisations
      WHERE LOWER(slug) = $1
         OR LOWER(display_name) = $1
      LIMIT 1`,
    [lookupValue]
  );
  return result.rows[0] ?? null;
}

function buildIntegrationMetadata(rawPayload) {
  return {
    source: 'clickup',
    receivedAt: new Date().toISOString(),
    payload: rawPayload,
  };
}

function mapMatterRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    organisationId: row.organisation_id,
    matterNumber: row.matter_number,
    title: row.title,
    status: row.status,
    expertName: row.expert_name,
    dateOfInstruction: row.date_of_instruction,
    clickupTaskId: row.clickup_task_id,
    documentStorageUrl: row.document_storage_url,
    metadata: row.metadata,
    integrationMetadata: row.integration_metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

router.post('/matters', async (req, res, next) => {
  const sharedSecret = process.env.CLICKUP_SHARED_SECRET;
  if (!sharedSecret) {
    return res.status(500).json({ error: 'ClickUp integration is not configured' });
  }

  console.log("---- Incoming ClickUp Webhook ----");
  console.log("Timestamp:", new Date().toISOString());

  console.log("Headers:", JSON.stringify(req.headers, null, 2));
  console.log("Query Params:", JSON.stringify(req.query, null, 2));
  console.log("Body:", JSON.stringify(req.body, null, 2));

  console.log("Raw Authorization Header:", req.header("Authorization"));
  console.log("X-Integration-Token Header:", req.header("X-Integration-Token"));
  console.log("-------------------------------------");

 // const token = req.header('X-Integration-Token');
  const rawAuthHeader = req.header('Authorization') || '';
  const bearerToken   = rawAuthHeader.replace(/^Bearer\s+/i, '').trim();
  const token = req.header('X-Integration-Token') || bearerToken;

  console.log("Shared Secret (first 6 chars):", sharedSecret?.slice(0, 6));
  console.log("Header Token:", req.header('X-Integration-Token'));
  console.log("Bearer Token:", bearerToken);
  console.log("Final Token Used:", token);

  if (!token || token !== sharedSecret) {
    return res.status(401).json({ error: 'Unauthorised' });
  }


  const payload = {
    ...(req.body ?? {}),
    ...(req.query ?? {}),
  };
  console.log("Combined Payload:", JSON.stringify(payload, null, 2));
  const organisationRef = pickFirst(payload.organisation, payload.organisationSlug, payload.organisation_name);
  const expertName = pickFirst(payload.expertName, payload.expert_name);
  const dateRaw = pickFirst(payload.dateOfInstruction, payload.date_of_instruction);
  const matterReference = pickFirst(payload.matterReferenceNumber, payload.matter_reference_number);
  const clickupTaskId = pickFirst(payload.clickupTaskId, payload.clickup_task_id);
  const titleInput = pickFirst(payload.title, payload.matterTitle, payload.matter_title);
  const storageUrl = pickFirst(
    payload.documentStorageUrl,
    payload.document_storage_url,
    payload.documentStorageLink,
    payload.document_storage_link
  );

  if (!organisationRef) {
    return res.status(400).json({ error: 'organisation is required' });
  }
  if (!expertName) {
    return res.status(400).json({ error: 'expertName is required' });
  }

  const dateOfInstruction = normaliseDate(dateRaw);
  if (!dateOfInstruction) {
    return res.status(400).json({ error: 'dateOfInstruction must be a valid date' });
  }

  try {
    const organisation = await findOrganisation(organisationRef);
    if (!organisation) {
      return res.status(404).json({ error: `Organisation ${organisationRef} not found` });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      let existingMatter = null;
      if (clickupTaskId) {
        const existingByTask = await client.query(
          `SELECT *
             FROM matters
            WHERE clickup_task_id = $1
            LIMIT 1`,
          [clickupTaskId]
        );
        existingMatter = existingByTask.rows[0] ?? null;
      }

      if (!existingMatter && matterReference) {
        const existingByNumber = await client.query(
          `SELECT *
             FROM matters
            WHERE organisation_id = $1
              AND matter_number = $2
            LIMIT 1`,
          [organisation.id, matterReference]
        );
        existingMatter = existingByNumber.rows[0] ?? null;
      }

      const resolvedMatterNumber =
        matterReference ??
        existingMatter?.matter_number ??
        clickupTaskId ??
        `clickup-${Date.now().toString(36)}`;
      const resolvedTitle =
        titleInput ??
        existingMatter?.title ??
        `Matter ${resolvedMatterNumber}`;
      const integrationMetadata = buildIntegrationMetadata(payload);
      const integrationMetadataJson = JSON.stringify(integrationMetadata);
      const params = {
        title: resolvedTitle,
        matterNumber: resolvedMatterNumber,
        expertName,
        dateOfInstruction,
        clickupTaskId,
        storageUrl,
        integrationMetadataJson,
        organisationId: organisation.id,
      };

      let resultRow;
      if (existingMatter) {
        const updateResult = await client.query(
          `UPDATE matters
              SET matter_number = $1,
                  title = $2,
                  date_of_instruction = $3,
                  expert_name = $4,
                  clickup_task_id = COALESCE($5, clickup_task_id),
                  document_storage_url = COALESCE($6, document_storage_url),
                  integration_metadata = $7::jsonb,
                  updated_at = NOW()
            WHERE id = $8
          RETURNING *`,
          [
            params.matterNumber,
            params.title,
            params.dateOfInstruction,
            params.expertName,
            params.clickupTaskId,
            params.storageUrl,
            params.integrationMetadataJson,
            existingMatter.id,
          ]
        );
        resultRow = updateResult.rows[0];
      } else {
        const insertResult = await client.query(
          `INSERT INTO matters (
             organisation_id,
             matter_number,
             title,
             date_of_instruction,
             expert_name,
             clickup_task_id,
             document_storage_url,
             integration_metadata
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         RETURNING *`,
          [
            params.organisationId,
            params.matterNumber,
            params.title,
            params.dateOfInstruction,
            params.expertName,
            params.clickupTaskId,
            params.storageUrl,
            params.integrationMetadataJson,
          ]
        );
        resultRow = insertResult.rows[0];
      }

      await client.query('COMMIT');

      const responseBody = {
        organisation: {
          id: organisation.id,
          slug: organisation.slug,
          displayName: organisation.displayName,
        },
        matter: mapMatterRow(resultRow),
        idempotent: Boolean(existingMatter),
      };

      return res.status(existingMatter ? 200 : 201).json(responseBody);
    } catch (error) {
      await client.query('ROLLBACK');
      return next(error);
    } finally {
      client.release();
    }
  } catch (error) {
    return next(error);
  }
});

export default router;

