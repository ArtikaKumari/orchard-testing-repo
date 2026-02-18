import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import app from '../server.js'
import pool from '../config/database.js'

describe('Facts API', () => {
  const defaultTemplateCode = 'medicolegal-standard'
  const baselineDefaultSections = JSON.stringify([
    { code: 'summary', display_name: 'Summary', display_order: 0 },
  ])
  let testThreadId
  let testMessageId
  let testMatterId

  beforeAll(async () => {
    const template = await pool.query(
      `SELECT code FROM report_templates WHERE code = $1`,
      [defaultTemplateCode]
    )
    if (template.rows.length === 0) {
      await pool.query(
        `INSERT INTO report_templates (code, display_name, description, default_sections)
         VALUES ($1, 'Medicolegal Report', 'Seeded default template for tests', $2::jsonb)`,
        [defaultTemplateCode, baselineDefaultSections]
      )
    } else {
      await pool.query(
        `UPDATE report_templates
            SET display_name = 'Medicolegal Report',
                default_sections = $2::jsonb
          WHERE code = $1`,
        [defaultTemplateCode, baselineDefaultSections]
      )
    }

    // Create test matter, thread, message
    const matterNumber = `TEST-${Date.now()}`
    const matter = await pool.query(
      `INSERT INTO matters (id, title, organisation_id, matter_number)
       VALUES (gen_random_uuid(), 'Test Matter', (SELECT id FROM organisations LIMIT 1), $1)
       RETURNING id`,
      [matterNumber]
    )
    testMatterId = matter.rows[0].id
    const thread = await pool.query(
      `INSERT INTO chat_threads (matter_id, title) VALUES ($1, 'Test Thread') RETURNING id`,
      [testMatterId]
    )
    testThreadId = thread.rows[0].id
    const message = await pool.query(
      `INSERT INTO chat_messages (thread_id, role, content) VALUES ($1, 'assistant', 'Test') RETURNING id`,
      [testThreadId]
    )
    testMessageId = message.rows[0].id
  })

  afterAll(async () => {
    await pool.query('DELETE FROM matters WHERE id = $1', [testMatterId])
    await pool.end()
  })

  it('GET /api/facts/:threadId returns facts for thread', async () => {
    const res = await request(app).get(`/api/facts/${testThreadId}`)
    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('facts')
    expect(Array.isArray(res.body.facts)).toBe(true)
  })

  it('POST /api/facts creates a fact', async () => {
    const res = await request(app)
      .post('/api/facts')
      .send({
        messageId: testMessageId,
        threadId: testThreadId,
        sentenceId: 's1',
        originalText: 'Test claim text',
        citations: [{ document_id: 'doc1', page: 1 }]
      })
    expect(res.status).toBe(201)
    expect(res.body).toHaveProperty('id')
    expect(res.body.originalText).toBe('Test claim text')
  })

  it('PATCH /api/facts/:id updates status', async () => {
    // First create a fact
    const create = await request(app)
      .post('/api/facts')
      .send({
        messageId: testMessageId,
        threadId: testThreadId,
        sentenceId: 's2',
        originalText: 'Another claim'
      })

    const res = await request(app)
      .patch(`/api/facts/${create.body.id}`)
      .send({ status: 'accepted' })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('accepted')
    expect(res.body.reviewedAt).not.toBeNull()
  })

  it('PATCH /api/facts/:id updates edited text', async () => {
    // First create a fact
    const create = await request(app)
      .post('/api/facts')
      .send({
        messageId: testMessageId,
        threadId: testThreadId,
        sentenceId: 's3',
        originalText: 'Original claim'
      })

    const res = await request(app)
      .patch(`/api/facts/${create.body.id}`)
      .send({ editedText: 'Edited claim' })

    expect(res.status).toBe(200)
    expect(res.body.editedText).toBe('Edited claim')
    expect(res.body.originalText).toBe('Original claim')
  })

  it('POST /api/facts validates required fields', async () => {
    const res = await request(app)
      .post('/api/facts')
      .send({
        messageId: testMessageId,
        threadId: testThreadId
        // Missing sentenceId and originalText
      })

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('PATCH /api/facts/:id returns 404 for non-existent fact', async () => {
    const res = await request(app)
      .patch('/api/facts/00000000-0000-0000-0000-000000000000')
      .send({ status: 'accepted' })

    expect(res.status).toBe(404)
    expect(res.body).toHaveProperty('error')
  })

  it('DELETE /api/facts/:id deletes a fact', async () => {
    // First create a fact
    const create = await request(app)
      .post('/api/facts')
      .send({
        messageId: testMessageId,
        threadId: testThreadId,
        sentenceId: 's4',
        originalText: 'Fact to delete'
      })

    const deleteRes = await request(app)
      .delete(`/api/facts/${create.body.id}`)

    expect(deleteRes.status).toBe(204)

    // Verify it's gone
    const getRes = await request(app).get(`/api/facts/${testThreadId}`)
    const deletedFact = getRes.body.facts.find(f => f.id === create.body.id)
    expect(deletedFact).toBeUndefined()
  })
})
