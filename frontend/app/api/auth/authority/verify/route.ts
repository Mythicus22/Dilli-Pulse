import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5001';

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const cookieToken = request.cookies.get('authorityToken')?.value;
    const authorization = authHeader || (cookieToken ? `Bearer ${cookieToken}` : null);

    if (!authorization) {
      return NextResponse.json(
        { message: 'No authorization token' },
        { status: 401 }
      );
    }

    const response = await fetch(`${BACKEND_URL}/api/auth/authority/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authorization,
      },
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('Authority verify API error:', error);
    return NextResponse.json(
      { message: 'Internal server error' },
      { status: 500 }
    );
  }
}
