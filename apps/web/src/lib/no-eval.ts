import { config } from 'zod';

// zod tries whether it may write code at run time. Our rules forbid that, and Firefox complains.
// This file comes first, because every schema looks at the setting when it is made.
config({ jitless: true });
