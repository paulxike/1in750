// 学校补充的接口（Deno 运行的入口）。平台在部署时注入 ./_qoder/backend.mjs，本地不要放进 _qoder 目录。
// 路由和校验在 routes.mjs；这里只把数据库和密钥接上。
import { createDatabaseClient, createSiteContext, errorResponse, BackendError } from './_qoder/backend.mjs';
import { application } from './routes.mjs';

const handle = application({ db: createDatabaseClient(), BackendError, adminKey: () => Deno.env.get('SUGGEST_ADMIN_KEY') });
Deno.serve(async request => {
  let context;
  try { context = createSiteContext(request); return await handle(context); }
  catch (error) { return errorResponse(error, context?.requestId); }
});
