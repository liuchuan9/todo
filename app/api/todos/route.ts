import { NextResponse } from 'next/server';
import supabaseServer from '../../../lib/supabaseServer';
import { getAuthenticatedUser } from '../../../lib/auth';

// GET /api/todos
export async function GET(request: Request) {
  const authResult = await getAuthenticatedUser(request);
  if ('error' in authResult) return authResult.error;

  const { data, error } = await supabaseServer
    .from('todos')
    .select('*')
    .order('inserted_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

// POST /api/todos  { content }
export async function POST(request: Request) {
  const authResult = await getAuthenticatedUser(request);
  if ('error' in authResult) return authResult.error;

  const body = await request.json();
  const content = body?.content;
  if (!content || typeof content !== 'string') {
    return NextResponse.json({ error: 'content is required' }, { status: 400 });
  }

  const { data, error } = await supabaseServer
    .from('todos')
    .insert({ content })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}

// PATCH /api/todos  { id, is_complete?, content? }
export async function PATCH(request: Request) {
  const authResult = await getAuthenticatedUser(request);
  if ('error' in authResult) return authResult.error;

  const body = await request.json();
  const id = body?.id;
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const updateData: any = {};
  if (body.is_complete !== undefined) updateData.is_complete = body.is_complete;
  if (body.content !== undefined) updateData.content = body.content;

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ error: 'At least one field to update is required' }, { status: 400 });
  }

  const { data, error } = await supabaseServer
    .from('todos')
    .update(updateData)
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

// DELETE /api/todos?id=123
export async function DELETE(request: Request) {
  const authResult = await getAuthenticatedUser(request);
  if ('error' in authResult) return authResult.error;

  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const { data, error } = await supabaseServer.from('todos').delete().eq('id', Number(id)).select();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
