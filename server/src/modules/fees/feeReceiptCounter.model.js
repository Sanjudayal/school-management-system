import mongoose from 'mongoose';

const feeReceiptCounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    year: { type: Number, required: true, min: 2000, max: 9999 },
    sequence: { type: Number, required: true, min: 0, max: 999999999 },
  },
  { timestamps: false }
);

export const FeeReceiptCounter =
  mongoose.models.FeeReceiptCounter ||
  mongoose.model('FeeReceiptCounter', feeReceiptCounterSchema);
