import { env } from './config/env.js'; // valida variables antes de arrancar
import { app } from './app.js';
import { checkConfig } from './notion/check.js';

app.listen(env.port, () => {
  console.log(`App en http://localhost:${env.port}`);
  checkConfig(); // avisa si fields.js no coincide con tus BD (no frena el arranque)
});
