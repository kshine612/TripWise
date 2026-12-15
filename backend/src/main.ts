import { createApp } from './app';
import { config } from './core/config';

createApp().listen(config.port, () => console.log(`TripWise API on http://localhost:${config.port}  (Swagger: /docs)`));
