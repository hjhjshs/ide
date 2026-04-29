import express from 'express';
import { setupRoutes } from './api';

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(express.json());

// 路由
setupRoutes(app);

// 启动服务
export function startServer() {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

// 如果直接运行此文件
if (require.main === module) {
  startServer();
}
