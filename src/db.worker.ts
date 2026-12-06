/// <reference lib="webworker" />

import type { OpType } from './@types';
import { Database } from './worker/database';

const db = new Database();

addEventListener(
  'message',
  ({ data }: MessageEvent<{ message: OpType; data: never }>) => {
    try {
      const reply = db.connect(data);
      postMessage({
        message: data.message,
        data: reply,
      });
    } catch (e) {
      postMessage({
        message: 'error',
        data: e,
      });
    }
  }
);
