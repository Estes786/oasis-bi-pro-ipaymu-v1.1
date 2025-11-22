// iPaymu Payment Integration with Split Payment Support
// Based on iPaymu API documentation and best practices

import crypto from 'crypto';

export interface IPaymuConfig {
  va: string; // Virtual Account number
  apiKey: string; // API Key from iPaymu dashboard
  isProduction: boolean;
}

export interface IPaymuPaymentRequest {
  orderId: string;
  amount: number;
  notifyUrl: string;
  returnUrl: string;
  cancelUrl: string;
  product: string[];
  qty: string[];
  price: string[];
  description: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  comments?: string;
}

export interface IPaymuSplitPaymentRequest extends IPaymuPaymentRequest {
  splitPayment: {
    recipientVa: string; // Sub-merchant VA number
    amount: number; // Amount to split (in IDR)
    percentage?: number; // OR percentage (0-100)
  }[];
}

export interface IPaymuPaymentResponse {
  status: number;
  data: {
    sessionId: string;
    url: string; // Payment redirect URL
    expired: string; // Expiry time
  };
}

export interface IPaymuPaymentMethod {
  id: string;
  name: string;
  description: string;
  fee: string;
  icon: string;
}

// Supported payment methods by iPaymu
export const IPAYMU_PAYMENT_METHODS: IPaymuPaymentMethod[] = [
  {
    id: 'va',
    name: 'Virtual Account',
    description: 'BCA, BNI, BRI, Mandiri, CIMB Niaga, Permata',
    fee: 'Rp 3.500 - Rp 4.500 per transaksi',
    icon: '🏦'
  },
  {
    id: 'credit_card',
    name: 'Kartu Kredit',
    description: 'Visa, Mastercard, JCB, Amex',
    fee: '2.5% + Rp 2.000 per transaksi',
    icon: '💳'
  },
  {
    id: 'qris',
    name: 'QRIS',
    description: 'Scan QR dengan semua e-wallet',
    fee: 'Hubungi support',
    icon: '📱'
  },
  {
    id: 'ewallet',
    name: 'E-Wallet',
    description: 'GoPay, OVO, DANA, ShopeePay, LinkAja',
    fee: 'Hubungi support',
    icon: '📲'
  },
  {
    id: 'cod',
    name: 'Cash on Delivery (COD)',
    description: 'Bayar saat barang diterima',
    fee: 'Sesuai kesepakatan',
    icon: '💵'
  },
  {
    id: 'convenience_store',
    name: 'Convenience Store',
    description: 'Indomaret, Alfamart, dll',
    fee: 'Hubungi support',
    icon: '🏪'
  }
];

// Get iPaymu configuration from environment variables
export function getIPaymuConfig(): IPaymuConfig {
  const env = process.env.NEXT_PUBLIC_IPAYMU_ENV || 'sandbox';
  
  return {
    va: process.env.IPAYMU_VA || '',
    apiKey: process.env.IPAYMU_API_KEY || '',
    isProduction: env === 'production',
  };
}

// Generate signature for API requests
export function generateIPaymuSignature(
  body: Record<string, any>,
  method: 'POST' | 'GET' = 'POST'
): string {
  const config = getIPaymuConfig();
  const bodyEncoded = method === 'POST' 
    ? JSON.stringify(body)
    : Object.keys(body)
        .sort()
        .map(key => `${key}=${body[key]}`)
        .join('&');
  
  const stringToSign = method + ':' + config.va + ':' + bodyEncoded.toLowerCase() + ':' + config.apiKey;
  
  const signature = crypto
    .createHmac('sha256', config.apiKey)
    .update(stringToSign)
    .digest('hex');
  
  return signature;
}

// Get iPaymu API base URL
export function getIPaymuApiUrl(): string {
  const config = getIPaymuConfig();
  return config.isProduction
    ? 'https://my.ipaymu.com/api/v2'
    : 'https://sandbox.ipaymu.com/api/v2';
}

// Create standard payment (Direct Payment)
export async function createIPaymuPayment(
  request: IPaymuPaymentRequest
): Promise<IPaymuPaymentResponse> {
  const config = getIPaymuConfig();
  const url = `${getIPaymuApiUrl()}/payment`;
  
  const body = {
    name: request.buyerName,
    phone: request.buyerPhone,
    email: request.buyerEmail,
    amount: request.amount,
    notifyUrl: request.notifyUrl,
    returnUrl: request.returnUrl,
    cancelUrl: request.cancelUrl,
    referenceId: request.orderId,
    product: request.product,
    qty: request.qty,
    price: request.price,
    description: request.description,
    comments: request.comments || 'OASIS BI PRO Payment',
  };

  const signature = generateIPaymuSignature(body, 'POST');

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      va: config.va,
      signature: signature,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`iPaymu API error: ${response.statusText} - ${JSON.stringify(errorData)}`);
  }

  const data: IPaymuPaymentResponse = await response.json();
  
  if (data.status !== 200) {
    throw new Error(`iPaymu payment creation failed: ${JSON.stringify(data)}`);
  }

  return data;
}

// Create Split Payment (Marketplace/Aggregator Model)
export async function createIPaymuSplitPayment(
  request: IPaymuSplitPaymentRequest
): Promise<IPaymuPaymentResponse> {
  const config = getIPaymuConfig();
  const url = `${getIPaymuApiUrl()}/payment/split`;
  
  // Calculate split payment details
  const splitDetails = request.splitPayment.map(split => ({
    recipient_va: split.recipientVa,
    amount: split.amount,
    percentage: split.percentage || Math.round((split.amount / request.amount) * 100),
  }));

  const body = {
    name: request.buyerName,
    phone: request.buyerPhone,
    email: request.buyerEmail,
    amount: request.amount,
    notifyUrl: request.notifyUrl,
    returnUrl: request.returnUrl,
    cancelUrl: request.cancelUrl,
    referenceId: request.orderId,
    product: request.product,
    qty: request.qty,
    price: request.price,
    description: request.description,
    comments: request.comments || 'OASIS BI PRO Split Payment',
    split_payment: splitDetails, // Split Payment configuration
  };

  const signature = generateIPaymuSignature(body, 'POST');

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      va: config.va,
      signature: signature,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`iPaymu Split Payment API error: ${response.statusText} - ${JSON.stringify(errorData)}`);
  }

  const data: IPaymuPaymentResponse = await response.json();
  
  if (data.status !== 200) {
    throw new Error(`iPaymu split payment creation failed: ${JSON.stringify(data)}`);
  }

  return data;
}

// Check payment status (Transaction Status)
export async function checkIPaymuPaymentStatus(
  transactionId: string
): Promise<any> {
  const config = getIPaymuConfig();
  const url = `${getIPaymuApiUrl()}/transaction`;
  
  const body = {
    transactionId: transactionId,
  };

  const signature = generateIPaymuSignature(body, 'POST');

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      va: config.va,
      signature: signature,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`iPaymu API error: ${response.statusText}`);
  }

  return await response.json();
}

// Verify webhook callback signature
export function verifyIPaymuCallback(
  body: Record<string, any>,
  receivedSignature: string
): boolean {
  const config = getIPaymuConfig();
  
  // Sort keys alphabetically
  const sortedBody = Object.keys(body)
    .sort()
    .reduce((acc, key) => {
      acc[key] = body[key];
      return acc;
    }, {} as Record<string, any>);

  const bodyString = JSON.stringify(sortedBody).toLowerCase();
  const stringToSign = 'POST:' + config.va + ':' + bodyString + ':' + config.apiKey;
  
  const calculatedSignature = crypto
    .createHmac('sha256', config.apiKey)
    .update(stringToSign)
    .digest('hex');

  return calculatedSignature === receivedSignature;
}

// Calculate split payment fee (Rp 150 per split)
export function calculateSplitPaymentFee(numberOfSplits: number): number {
  const FEE_PER_SPLIT = 150; // IDR per split transaction
  return numberOfSplits * FEE_PER_SPLIT;
}

// Format IDR currency
export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount);
}

// Helper: Create simple subscription payment
export async function createSubscriptionPayment(params: {
  orderId: string;
  planName: string;
  planPrice: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notifyUrl: string;
  returnUrl: string;
  cancelUrl: string;
}): Promise<IPaymuPaymentResponse> {
  return createIPaymuPayment({
    orderId: params.orderId,
    amount: params.planPrice,
    product: [params.planName],
    qty: ['1'],
    price: [params.planPrice.toString()],
    description: `Subscription: ${params.planName}`,
    buyerName: params.customerName,
    buyerEmail: params.customerEmail,
    buyerPhone: params.customerPhone,
    notifyUrl: params.notifyUrl,
    returnUrl: params.returnUrl,
    cancelUrl: params.cancelUrl,
    comments: `OASIS BI PRO - ${params.planName} Plan`,
  });
}

// Helper: Validate required environment variables
export function validateIPaymuConfig(): { valid: boolean; errors: string[] } {
  const config = getIPaymuConfig();
  const errors: string[] = [];

  if (!config.va) {
    errors.push('IPAYMU_VA environment variable is required');
  }
  if (!config.apiKey) {
    errors.push('IPAYMU_API_KEY environment variable is required');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
