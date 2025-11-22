import { NextRequest, NextResponse } from 'next/server';
import { createSubscriptionPayment, validateIPaymuConfig } from '@/lib/ipaymu';
import { nanoid } from 'nanoid';

export async function POST(request: NextRequest) {
  try {
    // Validate iPaymu configuration
    const configValidation = validateIPaymuConfig();
    if (!configValidation.valid) {
      return NextResponse.json(
        { error: 'iPaymu configuration invalid', details: configValidation.errors },
        { status: 500 }
      );
    }

    // Parse request body
    const body = await request.json();
    const {
      planName,
      planPrice,
      customerName,
      customerEmail,
      customerPhone,
    } = body;

    // Validate required fields
    if (!planName || !planPrice || !customerName || !customerEmail || !customerPhone) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Validate phone number format (Indonesian)
    const phoneRegex = /^(\+62|62|0)[0-9]{9,12}$/;
    if (!phoneRegex.test(customerPhone)) {
      return NextResponse.json(
        { error: 'Invalid Indonesian phone number format. Use format: +62xxx or 08xxx' },
        { status: 400 }
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(customerEmail)) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      );
    }

    // Generate unique order ID
    const orderId = `OASIS-${Date.now()}-${nanoid(8)}`;

    // Get base URL for callbacks
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;

    // Create iPaymu payment
    const paymentResponse = await createSubscriptionPayment({
      orderId,
      planName,
      planPrice,
      customerName,
      customerEmail,
      customerPhone,
      notifyUrl: `${baseUrl}/api/ipaymu/webhook`,
      returnUrl: `${baseUrl}/payment/success?orderId=${orderId}`,
      cancelUrl: `${baseUrl}/payment/cancel?orderId=${orderId}`,
    });

    // Log payment creation (for debugging)
    console.log('[iPaymu Payment] Created:', {
      orderId,
      planName,
      amount: planPrice,
      customer: customerEmail,
      sessionId: paymentResponse.data.sessionId,
    });

    // Return payment URL to client
    return NextResponse.json({
      success: true,
      orderId,
      paymentUrl: paymentResponse.data.url,
      sessionId: paymentResponse.data.sessionId,
      expired: paymentResponse.data.expired,
    });

  } catch (error: any) {
    console.error('[iPaymu Payment Error]:', error);
    
    return NextResponse.json(
      { 
        error: 'Payment creation failed', 
        message: error.message,
        details: error.toString()
      },
      { status: 500 }
    );
  }
}
