import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'

vi.mock('../config/database.js', () => ({
  default: { query: vi.fn() }
}))

vi.mock('../services/storage/index.js', () => ({
  loadImageAsBase64: vi.fn(async () => 'base64img')
}))

describe('Spans API', () => {
  let app
  let pool

  beforeEach(async () => {
    vi.resetModules()
    pool = (await import('../config/database.js')).default
    const mod = await import('../server.js')
    app = mod.default
  })

  it('POST /api/spans/lookup returns spans', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        {
          spanId: 'span-1',
          documentId: 'doc-1',
          pageIndex: 0,
          text: 'Span text',
          bbox: null,
          origin: null,
          confidence: null,
          pageOnly: false,
        },
      ],
    })

    const res = await request(app)
      .post('/api/spans/lookup')
      .send({ spanIds: ['span-1'] })

    expect(res.status).toBe(200)
    expect(res.body.spans).toHaveLength(1)
    expect(res.body.spans[0].spanId).toBe('span-1')
    expect(res.body.spans[0].page).toBe(1)
  })

  it('POST /api/spans/pages returns page assets', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [
          {
            documentId: 'doc-1',
            pageIndex: 0,
            storagePath: 'path/to/image.png',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            spanId: 'span-1',
            documentId: 'doc-1',
            pageIndex: 0,
            text: 'Span text',
            bbox: null,
            origin: null,
            confidence: null,
            pageOnly: false,
          },
        ],
      })

    const res = await request(app)
      .post('/api/spans/pages')
      .send({ pages: [{ documentId: 'doc-1', page: 1 }] })

    expect(res.status).toBe(200)
    expect(res.body.pages).toHaveLength(1)
    expect(res.body.pages[0].documentId).toBe('doc-1')
    expect(res.body.pages[0].pageImage).toBe('base64img')
    expect(res.body.pages[0].spans).toHaveLength(1)
  })
})
