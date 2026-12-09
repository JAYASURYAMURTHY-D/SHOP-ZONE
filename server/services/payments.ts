import crypto from 'crypto';
import type { GatewayMode, PaymentGateway } from '../types.ts';

export function getPaymentCapabilities(): {
  razorpayMode: 'razorpay_test' | 'simulated';
  stripeMode: 'stripe_test' | 'simulated';
} {
  const rzpId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const rzpSecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();

  return {
    razorpayMode: rzpId && rzpSecret ? 'razorpay_test' : 'simulated',
    stripeMode: stripeKey ? 'stripe_test' : 'simulated',
  };
}

export async function createRazorpayOrder(amountInr: number, receiptRef: string): Promise<{
  mode: 'razorpay_test' | 'simulated';
  orderId: string;
  keyId: string | null;
  amountPaise: number;
  currency: 'INR';
}> {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const amountPaise = Math.round(amountInr * 100);

  if (!keyId || !keySecret) {
    return {
      mode: 'simulated',
      orderId: `sim_rzp_order_${crypto.randomUUID().slice(0, 12)}`,
      keyId: null,
      amountPaise,
      currency: 'INR',
    };
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: receiptRef,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Razorpay order creation failed (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as { id: string };
  return {
    mode: 'razorpay_test',
    orderId: data.id,
    keyId,
    amountPaise,
    currency: 'INR',
  };
}

export function verifyRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
): boolean {
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const sigBuf = Buffer.from(razorpaySignature);
  const expBuf = Buffer.from(expected);
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function createStripeTestIntent(amountInr: number, description: string): Promise<{
  mode: 'stripe_test' | 'simulated';
  intentId: string;
  amountPaise: number;
  currency: 'inr';
}> {
  const secretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  const amountPaise = Math.round(amountInr * 100);

  if (!secretKey) {
    return {
      mode: 'simulated',
      intentId: `sim_pi_${crypto.randomUUID().slice(0, 14)}`,
      amountPaise,
      currency: 'inr',
    };
  }

  const formBody = new URLSearchParams({
    amount: String(amountPaise),
    currency: 'inr',
    description,
    'automatic_payment_methods[enabled]': 'true',
  });

  const response = await fetch('https://api.stripe.com/v1/payment_intents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formBody.toString(),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Stripe PaymentIntent creation failed (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as { id: string };
  return {
    mode: 'stripe_test',
    intentId: data.id,
    amountPaise,
    currency: 'inr',
  };
}

export function resolveSimulatedOrTestPayment(gateway: PaymentGateway): {
  gatewayMode: GatewayMode;
  gatewayOrderId: string | null;
  gatewayPaymentId: string;
} {
  if (gateway === 'Razorpay') {
    return {
      gatewayMode: 'simulated',
      gatewayOrderId: `sim_rzp_ord_${crypto.randomUUID().slice(0, 10)}`,
      gatewayPaymentId: `sim_rzp_pay_${crypto.randomUUID().slice(0, 10)}`,
    };
  }
  return {
    gatewayMode: 'simulated',
    gatewayOrderId: `sim_stripe_intent_${crypto.randomUUID().slice(0, 10)}`,
    gatewayPaymentId: `sim_stripe_ch_${crypto.randomUUID().slice(0, 10)}`,
  };
}
