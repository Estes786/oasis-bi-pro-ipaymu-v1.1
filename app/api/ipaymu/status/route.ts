import { NextRequest, NextResponse } from 'next/server';
import { checkIPaymuPaymentStatus, validateIPaymuConfig } from '@/lib/ipaymu';

export async function GET(request: NextRequest) {
  try {
    // Validate iPaymu configuration
    const configValidation = validateIPaymuConfig();
    if (!configValidation.valid) {
      return NextResponse.json(
        { error: 'iPaymu configuration invalid', details: configValidation.errors },
        { status: 500 }
      );
    }

    // Get transaction ID from query params
    const searchParams = request.nextUrl.searchParams;
    const transactionId = searchParams.get('transactionId');

    if (!transactionId) {
      return NextResponse.json(
        { error: 'Missing transactionId parameter' },
        { status: 400 }
      );
    }

    // Check payment status from iPaymu
    const statusResponse = await checkIPaymuPaymentStatus(transactionId);

    console.log('[iPaymu Status Check]:', {
      transactionId,
      status: statusResponse.data?.status,
      statusCode: statusResponse.data?.status_code,
    });

    return NextResponse.json({
      success: true,
      data: statusResponse.data,
    });

  } catch (error: any) {
    console.error('[iPaymu Status Check Error]:', error);
    
    return NextResponse.json(
      { 
        error: 'Status check failed', 
        message: error.message 
      },
      { status: 500 }
    );
  }
}
