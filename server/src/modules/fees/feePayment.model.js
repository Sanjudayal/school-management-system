import mongoose from 'mongoose';

const feePaymentSchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    feeRecordId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeRecord', required: true },
    amountPaid: {
      type: Number,
      required: true,
      min: 1,
      max: 100000000,
      validate: { validator: Number.isSafeInteger, message: 'Payment amount must be a safe integer paise value' },
    },
    paymentDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    paymentMethod: {
      type: String,
      required: true,
      enum: ['cash', 'bank_transfer', 'upi', 'cheque', 'other'],
    },
    receiptNumber: { type: String, required: true, trim: true, maxlength: 50 },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 100 },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reversedAt: { type: Date, default: null },
    reversedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reversalReason: { type: String, trim: true, maxlength: 300, default: null },
  },
  { timestamps: true }
);

feePaymentSchema.index(
  { schoolId: 1, receiptNumber: 1 },
  { unique: true, name: 'unique_receipt_per_school' }
);
feePaymentSchema.index(
  { schoolId: 1, idempotencyKey: 1 },
  { unique: true, name: 'unique_fee_payment_idempotency_per_school' }
);
feePaymentSchema.index({ schoolId: 1, feeRecordId: 1, paymentDate: -1 });

export const FeePayment =
  mongoose.models.FeePayment || mongoose.model('FeePayment', feePaymentSchema);
