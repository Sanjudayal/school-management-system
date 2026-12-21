import mongoose from 'mongoose';

const feeRecordSchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    studentEnrollmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentEnrollment', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
    feeType: {
      type: String,
      required: true,
      enum: ['tuition', 'transport', 'examination', 'library', 'other'],
      trim: true,
    },
    billingReference: { type: String, trim: true, maxlength: 100, default: null },
    totalAmount: {
      type: Number,
      required: true,
      min: 1,
      max: 100000000,
      validate: { validator: Number.isSafeInteger, message: 'Total amount must be a safe integer paise value' },
    },
    outstandingBalance: {
      type: Number,
      required: true,
      min: 0,
      max: 100000000,
      validate: [
        { validator: Number.isSafeInteger, message: 'Outstanding balance must be a safe integer paise value' },
        {
          validator(value) {
            return !Number.isSafeInteger(this.totalAmount) || value <= this.totalAmount;
          },
          message: 'Outstanding balance cannot exceed total amount',
        },
      ],
    },
    effectiveDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dueDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: {
      type: String,
      required: true,
      enum: ['unpaid', 'partially_paid', 'paid'],
      default: 'unpaid',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

feeRecordSchema.index({ schoolId: 1, studentEnrollmentId: 1, status: 1 });
feeRecordSchema.index({ schoolId: 1, academicYearId: 1, status: 1, dueDate: 1 });
feeRecordSchema.index(
  { schoolId: 1, studentEnrollmentId: 1, feeType: 1, billingReference: 1 },
  {
    unique: true,
    partialFilterExpression: { billingReference: { $type: 'string' } },
    name: 'unique_fee_identity_per_billing_reference',
  }
);
feeRecordSchema.index(
  { schoolId: 1, studentEnrollmentId: 1, feeType: 1 },
  {
    unique: true,
    partialFilterExpression: { billingReference: null },
    name: 'unique_blank_reference_fee_per_type',
  }
);

export const FeeRecord =
  mongoose.models.FeeRecord || mongoose.model('FeeRecord', feeRecordSchema);
