import apiClient from '../../services/apiClient.js';

export function rupeesToPaise(value) {
  const normalized = String(value).trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Enter a valid rupee amount with at most two decimal places.');
  }
  const [rupees, decimal = ''] = normalized.split('.');
  const paise = (BigInt(rupees) * 100n) + BigInt(decimal.padEnd(2, '0'));
  if (paise <= 0n || paise > 100000000n) {
    throw new Error('Fee amount must be between INR 0.01 and INR 10,00,000.');
  }
  return Number(paise);
}

export function paiseToRupees(paise) {
  const safePaise = BigInt(Number.isSafeInteger(Number(paise)) ? Number(paise) : 0);
  const whole = safePaise / 100n;
  const fraction = (safePaise % 100n).toString().padStart(2, '0');
  const digits = whole.toString();
  const formattedWhole = digits.length <= 3
    ? digits
    : `${digits.slice(0, -3).replace(/(\d)(?=(\d\d)+(?!\d))/g, '$1,')},${digits.slice(-3)}`;
  return `${formattedWhole}.${fraction}`;
}

export async function listFeeRecords(params = {}) {
  const { data } = await apiClient.get('/fee-records', { params });
  return data.data;
}

export async function listEligibleFeeEnrollments() {
  const { data } = await apiClient.get('/fee-records/eligible-enrollments');
  return data.data;
}

export async function createFeeRecord(payload) {
  const { data } = await apiClient.post('/fee-records', payload);
  return data.data;
}

export async function getFeeRecord(id) {
  const { data } = await apiClient.get(`/fee-records/${id}`);
  return data.data;
}

export async function recordFeePayment(id, payload) {
  const { data } = await apiClient.post(`/fee-records/${id}/payments`, payload);
  return data.data;
}

export async function reverseFeePayment(feeId, paymentId, payload) {
  const { data } = await apiClient.post(
    `/fee-records/${feeId}/payments/${paymentId}/reverse`,
    payload
  );
  return data.data;
}
