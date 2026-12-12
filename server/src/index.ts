import { env } from './config/env';
import { createApp } from './app';
import { startScheduledJobs } from './jobs/scheduler';

const app = createApp();

if (env.NODE_ENV !== 'test') {
  startScheduledJobs();
}

app.listen(env.PORT, () => {
  console.log(`Alder & Oak LMS API listening on http://localhost:${env.PORT}`);
  console.log(`Swagger UI available at http://localhost:${env.PORT}/api/docs`);
});
