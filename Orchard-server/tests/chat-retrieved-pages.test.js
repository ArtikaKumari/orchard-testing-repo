import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'

vi.mock('../config/database.js', () => ({
  default: { query: vi.fn() }
}))

describe('Chat retrieved pages API', () => {
  let app
  let pool

  beforeEach(async () => {
    vi.resetModules()
    pool = (await import('../config/database.js')).default
    const mod = await import('../server.js')
    app = mod.default
  })

  it('GET /api/chat/threads/:id/retrieved-pages returns aggregated pages', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        {
          documentId: 'doc-1',
          page: 1,
          documentTitle: 'Doc One',
          lastSeen: new Date().toISOString(),
        },
      ],
    })

    const res = await request(app).get('/api/chat/threads/thread-1/retrieved-pages')

    expect(res.status).toBe(200)
    expect(res.body.pages).toHaveLength(1)
    expect(res.body.pages[0].documentId).toBe('doc-1')
    expect(res.body.pages[0].page).toBe(1)
  })
})
