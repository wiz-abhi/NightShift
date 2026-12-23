import { disposable, demonstrate } from './supervisor.js';
console.log(JSON.stringify(await disposable(dir => demonstrate(dir)), null, 2));
