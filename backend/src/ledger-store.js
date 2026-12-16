import mongoose from 'mongoose';
import { defaults } from '../../shared/ledger.js';

const ID = 'personal';
const schema = new mongoose.Schema({
  _id: String,
  revision: { type: Number, required: true },
  ledger: { type: mongoose.Schema.Types.Mixed, required: true }
}, { versionKey: false, minimize: false });

export async function createLedgerStore({ uri, dbName }) {
  const connection = mongoose.createConnection(uri, {
    dbName,
    serverSelectionTimeoutMS: 5000
  });
  const Ledger = connection.model('Ledger', schema);

  try {
    await connection.asPromise();
    await Ledger.updateOne({ _id: ID }, {
      $setOnInsert: { revision: 0, ledger: defaults() }
    }, { upsert: true });
  } catch (error) {
    await connection.close();
    throw error;
  }

  return {
    health: () => connection.db.command({ ping: 1 }, { timeoutMS: 3000 }),
    get: () => Ledger.findById(ID, { _id: 0 }).lean(),
    replace: async (revision, ledger) => {
      const updated = await Ledger.updateOne({ _id: ID, revision }, {
        $set: { ledger },
        $inc: { revision: 1 }
      });
      return updated.modifiedCount === 1;
    },
    close: () => connection.close()
  };
}
