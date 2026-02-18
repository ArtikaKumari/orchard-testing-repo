import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import app from '../server.js'
import pool from '../config/database.js'

describe('Reports API', () => {
  const defaultTemplateCode = 'medicolegal-standard'
  const baselineDefaultSections = JSON.stringify([
    { code: 'summary', display_name: 'Summary', display_order: 0 },
  ])
  let testMatterId
  let testReportId
  let testSectionId
  let testThreadId
  let testMessageId
  let testFactId

  beforeAll(async () => {
    // Ensure baseline template exists for tests that rely on it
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

    // Create test matter (this will auto-create a report via trigger)
    const matterNumber = `TEST-REPORT-${Date.now()}`
    const matter = await pool.query(
      `INSERT INTO matters (id, title, organisation_id, matter_number)
       VALUES (gen_random_uuid(), 'Test Matter for Reports', (SELECT id FROM organisations LIMIT 1), $1)
       RETURNING id`,
      [matterNumber]
    )
    testMatterId = matter.rows[0].id

    // Get the auto-created report
    const report = await pool.query(
      'SELECT id FROM reports WHERE matter_id = $1 LIMIT 1',
      [testMatterId]
    )
    if (report.rows.length > 0) {
      testReportId = report.rows[0].id
    } else {
      const createdReport = await pool.query(
        `INSERT INTO reports (matter_id, title, template_code)
         VALUES ($1, 'Test Report', $2)
         RETURNING id`,
        [testMatterId, defaultTemplateCode]
      )
      testReportId = createdReport.rows[0].id
    }

    // Get a section from the auto-created report
    const section = await pool.query(
      'SELECT id FROM report_sections WHERE report_id = $1 LIMIT 1',
      [testReportId]
    )
    if (section.rows.length > 0) {
      testSectionId = section.rows[0].id
    } else {
      const createdSection = await pool.query(
        `INSERT INTO report_sections (report_id, code, display_name, display_order)
         VALUES ($1, 'test-section', 'Test Section', 0)
         RETURNING id`,
        [testReportId]
      )
      testSectionId = createdSection.rows[0].id
    }

    // Create test thread, message, and fact for section assignment tests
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

    const fact = await pool.query(
      `INSERT INTO facts (message_id, thread_id, matter_id, sentence_id, original_text)
       VALUES ($1, $2, $3, 's1', 'Test fact for section assignment')
       RETURNING id`,
      [testMessageId, testThreadId, testMatterId]
    )
    testFactId = fact.rows[0].id
  })

  afterAll(async () => {
    await pool.query('DELETE FROM matters WHERE id = $1', [testMatterId])
    await pool.end()
  })

  // =============================================================================
  // TEMPLATES
  // =============================================================================

  describe('Templates', () => {
    it('GET /api/reports/templates returns templates', async () => {
      const res = await request(app).get('/api/reports/templates')
      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('templates')
      expect(Array.isArray(res.body.templates)).toBe(true)
      // Should have at least the seeded template
      expect(res.body.templates.length).toBeGreaterThan(0)
    })

    it('GET /api/reports/templates/:code returns a specific template', async () => {
      const res = await request(app).get('/api/reports/templates/medicolegal-standard')
      expect(res.status).toBe(200)
      expect(res.body.code).toBe('medicolegal-standard')
      expect(res.body.displayName).toBe('Medicolegal Report')
      expect(Array.isArray(res.body.defaultSections)).toBe(true)
    })

    it('GET /api/reports/templates/:code returns 404 for unknown template', async () => {
      const res = await request(app).get('/api/reports/templates/nonexistent')
      expect(res.status).toBe(404)
    })
  })

  // =============================================================================
  // REPORTS
  // =============================================================================

  describe('Reports CRUD', () => {
    it('GET /api/reports/matter/:matterId returns reports for a matter', async () => {
      const res = await request(app).get(`/api/reports/matter/${testMatterId}`)
      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('reports')
      expect(Array.isArray(res.body.reports)).toBe(true)
      // Should have the auto-created report
      expect(res.body.reports.length).toBeGreaterThan(0)
    })

    it('GET /api/reports/:reportId returns a report with sections', async () => {
      const res = await request(app).get(`/api/reports/${testReportId}`)
      expect(res.status).toBe(200)
      expect(res.body.id).toBe(testReportId)
      expect(res.body).toHaveProperty('sections')
      expect(Array.isArray(res.body.sections)).toBe(true)
    })

    it('POST /api/reports creates a new report', async () => {
      const res = await request(app)
        .post('/api/reports')
        .send({
          matterId: testMatterId,
          title: 'Secondary Report',
          templateCode: 'medicolegal-standard'
        })
      expect(res.status).toBe(201)
      expect(res.body).toHaveProperty('id')
      expect(res.body.title).toBe('Secondary Report')
    })

    it('POST /api/reports validates required fields', async () => {
      const res = await request(app)
        .post('/api/reports')
        .send({ matterId: testMatterId })
      expect(res.status).toBe(400)
    })

    it('PATCH /api/reports/:reportId updates a report', async () => {
      const res = await request(app)
        .patch(`/api/reports/${testReportId}`)
        .send({ title: 'Updated Report Title' })
      expect(res.status).toBe(200)
      expect(res.body.title).toBe('Updated Report Title')
    })

    it('GET /api/reports/:reportId returns 404 for non-existent report', async () => {
      const res = await request(app).get('/api/reports/00000000-0000-0000-0000-000000000000')
      expect(res.status).toBe(404)
    })
  })

  // =============================================================================
  // SECTIONS
  // =============================================================================

  describe('Sections CRUD', () => {
    it('GET /api/reports/:reportId/sections returns sections', async () => {
      const res = await request(app).get(`/api/reports/${testReportId}/sections`)
      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('sections')
      expect(Array.isArray(res.body.sections)).toBe(true)
    })

    it('GET /api/reports/:reportId/sections/:sectionId returns a section with facts', async () => {
      const res = await request(app).get(`/api/reports/${testReportId}/sections/${testSectionId}`)
      expect(res.status).toBe(200)
      expect(res.body.id).toBe(testSectionId)
      expect(res.body).toHaveProperty('facts')
      expect(Array.isArray(res.body.facts)).toBe(true)
    })

    it('POST /api/reports/:reportId/sections creates a new section', async () => {
      const res = await request(app)
        .post(`/api/reports/${testReportId}/sections`)
        .send({
          code: 'custom-section',
          displayName: 'Custom Section'
        })
      expect(res.status).toBe(201)
      expect(res.body.code).toBe('custom-section')
      expect(res.body.displayName).toBe('Custom Section')
    })

    it('POST /api/reports/:reportId/sections validates required fields', async () => {
      const res = await request(app)
        .post(`/api/reports/${testReportId}/sections`)
        .send({ code: 'test' })
      expect(res.status).toBe(400)
    })

    it('PATCH /api/reports/:reportId/sections/:sectionId updates a section', async () => {
      const res = await request(app)
        .patch(`/api/reports/${testReportId}/sections/${testSectionId}`)
        .send({ prose: 'Test prose content' })
      expect(res.status).toBe(200)
      expect(res.body.prose).toBe('Test prose content')
    })
  })

  // =============================================================================
  // FACT-SECTION ASSIGNMENTS
  // =============================================================================

  describe('Fact-Section Assignments', () => {
    it('POST /api/reports/sections/:sectionId/facts assigns facts to a section', async () => {
      const res = await request(app)
        .post(`/api/reports/sections/${testSectionId}/facts`)
        .send({ factIds: [testFactId] })
      expect(res.status).toBe(201)
      expect(res.body).toHaveProperty('assignments')
      expect(res.body.assignments.length).toBe(1)
    })

    it('GET section includes assigned facts', async () => {
      const res = await request(app).get(`/api/reports/${testReportId}/sections/${testSectionId}`)
      expect(res.status).toBe(200)
      expect(res.body.facts.length).toBeGreaterThan(0)
      expect(res.body.facts[0].originalText).toBe('Test fact for section assignment')
    })

    it('POST /api/facts/:id/sections updates fact section assignments', async () => {
      // First create a new section
      const sectionRes = await request(app)
        .post(`/api/reports/${testReportId}/sections`)
        .send({
          code: 'another-section',
          displayName: 'Another Section'
        })
      const newSectionId = sectionRes.body.id

      // Assign fact to new section
      const res = await request(app)
        .post(`/api/facts/${testFactId}/sections`)
        .send({ sectionIds: [newSectionId] })
      expect(res.status).toBe(200)
      expect(res.body.sectionAssignments.length).toBe(1)
      expect(res.body.sectionAssignments[0].sectionId).toBe(newSectionId)
    })

    it('DELETE /api/reports/sections/:sectionId/facts/:factId unassigns a fact', async () => {
      // First assign the fact
      await request(app)
        .post(`/api/reports/sections/${testSectionId}/facts`)
        .send({ factIds: [testFactId] })

      // Then unassign
      const res = await request(app)
        .delete(`/api/reports/sections/${testSectionId}/facts/${testFactId}`)
      expect(res.status).toBe(204)

      // Verify it's unassigned
      const getRes = await request(app).get(`/api/reports/${testReportId}/sections/${testSectionId}`)
      const assignedFact = getRes.body.facts.find(f => f.id === testFactId)
      expect(assignedFact).toBeUndefined()
    })

    it('POST /api/reports/sections/:sectionId/facts validates factIds', async () => {
      const res = await request(app)
        .post(`/api/reports/sections/${testSectionId}/facts`)
        .send({})
      expect(res.status).toBe(400)
    })
  })

  // =============================================================================
  // FACTS WITH MATTER_ID
  // =============================================================================

  describe('Facts with matter_id', () => {
    it('POST /api/facts creates a fact with matter_id', async () => {
      const res = await request(app)
        .post('/api/facts')
        .send({
          messageId: testMessageId,
          threadId: testThreadId,
          matterId: testMatterId,
          sentenceId: 'test-s1',
          originalText: 'Fact with explicit matter ID'
        })
      expect(res.status).toBe(201)
      expect(res.body.matterId).toBe(testMatterId)
    })

    it('POST /api/facts resolves matter_id from thread if not provided', async () => {
      const res = await request(app)
        .post('/api/facts')
        .send({
          messageId: testMessageId,
          threadId: testThreadId,
          sentenceId: 'test-s2',
          originalText: 'Fact without explicit matter ID'
        })
      expect(res.status).toBe(201)
      expect(res.body.matterId).toBe(testMatterId)
    })

    it('GET /api/facts/matter/:matterId returns facts for a matter', async () => {
      const res = await request(app).get(`/api/facts/matter/${testMatterId}`)
      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('facts')
      expect(Array.isArray(res.body.facts)).toBe(true)
      expect(res.body.facts.length).toBeGreaterThan(0)
    })

    it('GET /api/facts/thread/:threadId returns facts with section assignments', async () => {
      const res = await request(app).get(`/api/facts/thread/${testThreadId}`)
      expect(res.status).toBe(200)
      expect(res.body.facts[0]).toHaveProperty('sectionAssignments')
    })
  })
})
