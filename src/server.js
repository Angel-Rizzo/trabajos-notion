import { env } from './config/env.js'; // valida variables antes de arrancar
import { app } from './app.js';

app.listen(env.port, () => console.log(`App en http://localhost:${env.port}`));
