// server.js
// Main Express server entry point for Orchard

import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import healthRoutes from './routes/health.js';
import organisationsRoutes from './routes/organisations.js';
import documentsRoutes from './routes/documents.js';
import queryRoutes from './routes/query.js';
import chronologyRoutes from './routes/chronology.js';
import categoriesRoutes from './routes/categories.js';
import taskDefinitionRoutes from './routes/task-definitions.js';
import ragorchRoutes from './routes/ragorch.js';
import adminRoutes from './routes/admin.js';
import promptsRoutes from './routes/prompts.js';
import clickupIntegrationRoutes from './routes/integrations-clickup.js';
import chatRoutes from './routes/chat.js';
import factQueriesRoutes from './routes/fact-queries.js';
import factsRoutes from './routes/facts.js';
import reportsRoutes from './routes/reports.js';
import templateFieldsRoutes from './routes/template-fields.js';
import reportFieldsRoutes from './routes/report-fields.js';
import spansRoutes from './routes/spans.js';
import errorHandler from './middleware/errorHandler.js';

// ES modules don't have __dirname, recreate it
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors()); // Enable CORS for frontend
app.use(express.json({ limit: '50mb' })); // Parse JSON request bodies
app.use(express.urlencoded({ extended: true, limit: '50mb' })); // Parse URL-encoded bodies

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// Request logging
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

// Routes
app.use('/api/health', healthRoutes);
app.use('/api/organisations', organisationsRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/task-definitions', taskDefinitionRoutes);
app.use('/api/ragorch', ragorchRoutes);
app.use('/api/document-categories', categoriesRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/prompts', promptsRoutes);
app.use('/api/query', queryRoutes);
app.use('/api/chronology', chronologyRoutes);
app.use('/api/integrations/clickup', clickupIntegrationRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/fact-queries', factQueriesRoutes);
app.use('/api/facts', factsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/template-fields', templateFieldsRoutes);
app.use('/api/report-fields', reportFieldsRoutes);
app.use('/api/spans', spansRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'Orchard Server',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      health: '/api/health',
      organisations: '/api/organisations',
      documents: '/api/documents',
      admin: '/api/admin',
      prompts: '/api/prompts',
      tasks: '/api/task-definitions',
      query: '/api/query',
      chronology: '/api/chronology',
      integrations: {
        clickup: '/api/integrations/clickup/matters'
      }
    }
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Export app for testing
export default app;

// Start server only if this file is run directly (not imported)
if (import.meta.url === `file://${process.argv[1]}`) {
  app.listen(PORT, () => {
    console.log('╔════════════════════════════════════════╗');
    console.log('║       Orchard Server Started           ║');
    console.log('╚════════════════════════════════════════╝');
    console.log(`\n🚀 Server running on http://localhost:${PORT}`);
    console.log(`📁 Upload endpoint: POST http://localhost:${PORT}/api/organisations/:orgId/matters/:matterId/documents`);
    console.log(`🔍 Query endpoint: POST http://localhost:${PORT}/api/query`);
    console.log(`📋 Chronology endpoint: POST http://localhost:${PORT}/api/chronology`);
    console.log(`💚 Health check: GET http://localhost:${PORT}/api/health`);
    console.log('\nPress Ctrl+C to stop\n');
  });
}

