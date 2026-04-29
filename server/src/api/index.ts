import { Application } from 'express';

export function setupRoutes(app: Application) {
  // 健康检查
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // 示例 API
  app.get('/api/hello', (req, res) => {
    res.json({ message: 'Hello from Electron backend!' });
  });

  // 在这里添加更多路由...
}
