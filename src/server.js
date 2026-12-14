import { app } from './app.js';

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`falcon-factory-demo listening on http://localhost:${port}`));
