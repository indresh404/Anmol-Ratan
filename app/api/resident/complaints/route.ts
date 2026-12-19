import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifySupabaseAccessToken } from "@/lib/supabase/server";

const createSchema = z.object({
  action: z.literal("create"),
  subject: z.string().trim().min(3, "Subject is required.").max(140),
  description: z.string().trim().min(5, "Description is required.").max(2000),
});

const upvoteSchema = z.object({
  action: z.literal("toggle_upvote"),
  complaint_id: z.string().uuid("Invalid post ID."),
});

const requestSchema = z.union([createSchema, upvoteSchema]);

interface PostRow {
  id: string;
  title: string;
  description: string;
  category: string | null;
  created_by: string | null;
  flat_id: number | string | null;
  status: string;
  created_at: string;
}

interface VoteRow {
  post_id: string;
  resident_id: string;
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
}

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
}

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return auth.slice(7).trim();
}

async function getActiveResident(token: string) {
  const authUser = await verifySupabaseAccessToken(token);
  if (!authUser) return null;
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("users")
    .select("user_id, type, status")
    .eq("user_id", authUser.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.type !== "resident" || data.status !== "active") return null;
  return authUser;
}

async function loadComplaints(userId: string) {
  const admin = getSupabaseAdminClient();
  const [postsRes, votesRes, usersRes, flatsRes] = await Promise.all([
    admin
      .from("posts")
      .select("id, title, description, category, created_by, flat_id, status, created_at")
      .eq("post_type", "PROBLEM")
      .order("created_at", { ascending: false })
      .limit(100),
    admin.from("post_votes").select("post_id, resident_id"),
    admin.from("users").select("user_id, name, email"),
    admin.from("flats").select("flat_id, wing, room_no"),
  ]);
  for (const res of [postsRes, votesRes, usersRes, flatsRes]) {
    if (res.error) throw new Error(res.error.message);
  }

  const posts = (postsRes.data ?? []) as PostRow[];
  const votes = (votesRes.data ?? []) as VoteRow[];
  const users = new Map(((usersRes.data ?? []) as UserRow[]).map((u) => [u.user_id, u]));
  const flats = new Map(
    ((flatsRes.data ?? []) as FlatRow[]).map((f) => [String(f.flat_id), f])
  );

  const votesByPost = new Map<string, VoteRow[]>();
  for (const vote of votes) {
    const key = vote.post_id;
    votesByPost.set(key, [...(votesByPost.get(key) ?? []), vote]);
  }

  return posts.map((post) => {
    const user = post.created_by ? users.get(post.created_by) : undefined;
    const flat = post.flat_id ? flats.get(String(post.flat_id)) : undefined;
    const postVotes = votesByPost.get(post.id) ?? [];
    return {
      complaint_id: post.id,
      resident_id: post.created_by ?? "",
      resident_name: user?.name || user?.email || "Resident",
      flat_label: flat ? `${flat.wing}-${flat.room_no}` : null,
      subject: post.title,
      description: post.description,
      status: post.status,
      created_at: post.created_at,
      upvote_count: postVotes.length,
      upvoted_by_me: postVotes.some((vote) => vote.resident_id === userId),
    };
  });
}

export async function GET(req: NextRequest) {
  const token = extractBearerToken(req);
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const authUser = await getActiveResident(token);
    if (!authUser) {
      return NextResponse.json({ error: "This account is not an active resident." }, { status: 403 });
    }
    const complaints = await loadComplaints(authUser.id);
    return NextResponse.json(
      { complaints },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load complaints." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = extractBearerToken(req);
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const authUser = await getActiveResident(token);
    if (!authUser) {
      return NextResponse.json({ error: "This account is not an active resident." }, { status: 403 });
    }

    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid complaint request." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();

    if (parsed.data.action === "create") {
      const { data: assignment, error: assignmentError } = await admin
        .from("flat_assignments")
        .select("flat_id")
        .eq("resident_id", authUser.id)
        .eq("approval_status", "Approved")
        .is("ended_at", null)
        .maybeSingle();
      if (assignmentError) throw new Error(assignmentError.message);

      const { data: inserted, error: insertError } = await admin
        .from("posts")
        .insert({
          post_type: "PROBLEM",
          title: parsed.data.subject,
          description: parsed.data.description,
          category: "Complaint",
          created_by: authUser.id,
          flat_id: assignment?.flat_id ?? null,
          status: "OPEN",
        })
        .select("id")
        .single();
      if (insertError) throw new Error(insertError.message);

      const complaints = await loadComplaints(authUser.id);
      return NextResponse.json({
        ok: true,
        complaint_id: inserted.id,
        complaints,
      });
    }

    const { data: post, error: postError } = await admin
      .from("posts")
      .select("id")
      .eq("id", parsed.data.complaint_id)
      .eq("post_type", "PROBLEM")
      .maybeSingle();
    if (postError) throw new Error(postError.message);
    if (!post) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    const { data: existing, error: existingError } = await admin
      .from("post_votes")
      .select("id")
      .eq("post_id", parsed.data.complaint_id)
      .eq("resident_id", authUser.id)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);

    if (existing) {
      const { error: deleteError } = await admin
        .from("post_votes")
        .delete()
        .eq("post_id", parsed.data.complaint_id)
        .eq("resident_id", authUser.id);
      if (deleteError) throw new Error(deleteError.message);
    } else {
      const { error: insertError } = await admin.from("post_votes").insert({
        post_id: parsed.data.complaint_id,
        resident_id: authUser.id,
      });
      if (insertError) throw new Error(insertError.message);
    }

    const complaints = await loadComplaints(authUser.id);
    return NextResponse.json({ ok: true, complaints });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to process complaint request." },
      { status: 500 }
    );
  }
}
