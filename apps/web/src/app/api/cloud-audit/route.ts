import { NextResponse } from 'next/server';
import { performLiveCloudAudit } from '../../../lib/live-cloud-auditor';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = await performLiveCloudAudit(body.targetUrl);
    return NextResponse.json(result);
  } catch (err: any) {
    const status = typeof err?.status === 'number' ? err.status : 500;
    return NextResponse.json(
      { error: err?.message || 'Cloud audit execution error.' },
      { status }
    );
  }
}
