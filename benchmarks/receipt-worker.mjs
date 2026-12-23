import { openSink } from '../src/sink.js';

const sink = openSink(process.argv[2]);
const stop = () => process.exit(1);
process.once('disconnect', stop);
process.once('message', ({ receipts, crash }) => {
  const dispositions = receipts.map(receipt => sink.receive(receipt));
  if (crash) {
    // The parent kills this process while the database is still open.
    process.send({ phase: 'committed' });
    return;
  }
  sink.close();
  process.send({ phase: 'finished', dispositions }, error => {
    if (error) throw error;
    process.off('disconnect', stop);
    process.disconnect();
  });
});
process.send({ phase: 'ready' });
