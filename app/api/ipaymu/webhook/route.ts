import { NextRequest, NextResponse } from 'next/server';
import { verifyIPaymuCallback } from '@/lib/ipaymu';

export async function POST(request: NextRequest) {
  try {
    // Parse webhook body
    const body = await request.json();
    
    // Get signature from headers
    const signature = request.headers.get('signature') || '';

    // Log incoming webhook (for debugging)
    console.log('[iPaymu Webhook] Received:', {
      transactionId: body.trx_id,
      status: body.status,
      amount: body.amount,
      referenceId: body.reference_id,
    });

    // Verify webhook signature
    const isValid = verifyIPaymuCallback(body, signature);
    
    if (!isValid) {
      console.error('[iPaymu Webhook] Invalid signature');
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    // Extract webhook data
    const {
      trx_id: transactionId,
      reference_id: orderId,
      status,
      status_code: statusCode,
      amount,
      via,
      channel,
      payment_method: paymentMethod,
      payment_name: paymentName,
      buyer_name: buyerName,
      buyer_email: buyerEmail,
      buyer_phone: buyerPhone,
    } = body;

    // TODO: Store transaction in database (Supabase or your preferred DB)
    // Example: await saveTransaction({ orderId, transactionId, status, amount, ... });
    
    // For now, just log the transaction details
    console.log('[iPaymu Webhook] Transaction Details:', {
      orderId,
      transactionId,
      status,
      statusCode,
      amount,
      paymentMethod: via || paymentMethod,
      channel,
      paymentName,
      buyerName,
      buyerEmail,
      buyerPhone,
    });

    // Handle different payment statuses
    if (status === 'berhasil' || statusCode === '1') {
      // Payment successful - activate subscription
      console.log('[iPaymu Webhook] Payment SUCCESS:', orderId);
      
      // TODO: Activate user subscription in your database
      // await activateSubscription(orderId, buyerEmail);
      
    } else if (status === 'pending' || statusCode === '0') {
      // Payment pending
      console.log('[iPaymu Webhook] Payment PENDING:', orderId);
      
    } else if (status === 'expired' || statusCode === '-1') {
      // Payment expired
      console.log('[iPaymu Webhook] Payment EXPIRED:', orderId);
      
    } else if (status === 'failed' || statusCode === '-2') {
      // Payment failed
      console.log('[iPaymu Webhook] Payment FAILED:', orderId);
    }

    // Return success response to iPaymu
    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error('[iPaymu Webhook Error]:', error);
    
    // Return success anyway (to prevent iPaymu retry spam)
    // Log error for manual investigation
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 200 } // Return 200 to prevent retries
    );
  }
}
