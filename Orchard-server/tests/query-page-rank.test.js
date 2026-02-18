import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'

vi.mock('../config/database.js', () => ({
  default: { query: vi.fn() }
}))

vi.mock('../services/embeddings/index.js', () => ({
  embedText: vi.fn(async () => [0.1, 0.2, 0.3])
}))

describe('Query page-rank API', () => {
  let app
  let pool

  beforeEach(async () => {
    vi.resetModules()
    pool = (await import('../config/database.js')).default
    const mod = await import('../server.js')
    app = mod.default
  })

  it('POST /api/query/page-rank returns ranked pages', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        { documentId: 'doc-1', page: 2, score: 0.9 },
        { documentId: 'doc-2', page: 5, score: 0.8 },
      ],
    })

    const res = await request(app)
      .post('/api/query/page-rank')
      .send({
        queryText: 'Test query',
        pageCandidates: [
          { documentId: 'doc-1', page: 2 },
          { documentId: 'doc-2', page: 5 },
        ],
        topK: 2,
      })

    expect(res.status).toBe(200)
    expect(res.body.pages).toHaveLength(2)
    expect(res.body.pages[0].documentId).toBe('doc-1')
  })
})
