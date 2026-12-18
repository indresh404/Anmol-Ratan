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
  complaint_id: z.coerce.number().int().positive(),
});

const requestSchema = z.union([createSchema, upvoteSchema]);

interface ComplaintRow {
  complaint_id: number | string;
  resident_id: string;
  flat_id: number | string | null;
  subject: string;
  description: string;
  status: string;
  created_at: string;
}

interface UpvoteRow {
  complaint_id: number | string;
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
  const [complaintsRes, upvotesRes, usersRes, flatsRes] = await Promise.all([
    admin
      .from("complaints")
      .select("complaint_id, resident_id, flat_id, subject, description, status, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    admin.from("complaint_upvotes").select("complaint_id, resident_id"),
    admin.from("users").select("user_id, name, email"),
    admin.from("flats").select("flat_id, wing, room_no"),
  ]);
  for (const res of [complaintsRes, upvotesRes, usersRes, flatsRes]) {
    if (res.error) throw new Error(res.error.message);
  }

  const complaints = (complaintsRes.data ?? []) as ComplaintRow[];
  const upvotes = (upvotesRes.data ?? []) as UpvoteRow[];
  const users = new Map(((usersRes.data ?? []) as UserRow[]).map((u) => [u.user_id, u]));
  const flats = new Map(
    ((flatsRes.data ?? []) as FlatRow[]).map((f) => [String(f.flat_id), f])
  );

  const upvotesByComplaint = new Map<string, UpvoteRow[]>();
  for (const upvote of upvotes) {
    const key = String(upvote.complaint_id);
    upvotesByComplaint.set(key, [...(upvotesByComplaint.get(key) ?? []), upvote]);
  }

  return complaints.map((complaint) => {
    const user = users.get(complaint.resident_id);
    const flat = complaint.flat_id ? flats.get(String(complaint.flat_id)) : null;
    const complaintUpvotes = upvotesByComplaint.get(String(complaint.complaint_id)) ?? [];
    return {
      complaint_id: Number(complaint.complaint_id),
      resident_id: complaint.resident_id,
      resident_name: user?.name || user?.email || "Resident",
      flat_label: flat ? `${flat.wing}-${flat.room_no}` : null,
      subject: complaint.subject,
      description: complaint.description,
      status: complaint.status,
      created_at: complaint.created_at,
      upvote_count: complaintUpvotes.length,
      upvoted_by_me: complaintUpvotes.some((upvote) => upvote.resident_id === userId),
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
        .from("complaints")
        .insert({
          resident_id: authUser.id,
          flat_id: assignment?.flat_id ?? null,
          subject: parsed.data.subject,
          description: parsed.data.description,
          status: "Open",
        })
        .select("complaint_id")
        .single();
      if (insertError) throw new Error(insertError.message);

      const complaints = await loadComplaints(authUser.id);
      return NextResponse.json({
        ok: true,
        complaint_id: Number(inserted.complaint_id),
        complaints,
      });
    }

    const { data: complaint, error: complaintError } = await admin
      .from("complaints")
      .select("complaint_id")
      .eq("complaint_id", parsed.data.complaint_id)
      .maybeSingle();
    if (complaintError) throw new Error(complaintError.message);
    if (!complaint) {
      return NextResponse.json({ error: "Complaint not found." }, { status: 404 });
    }

    const { data: existing, error: existingError } = await admin
      .from("complaint_upvotes")
      .select("complaint_id")
      .eq("complaint_id", parsed.data.complaint_id)
      .eq("resident_id", authUser.id)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);

    if (existing) {
      const { error: deleteError } = await admin
        .from("complaint_upvotes")
        .delete()
        .eq("complaint_id", parsed.data.complaint_id)
        .eq("resident_id", authUser.id);
      if (deleteError) throw new Error(deleteError.message);
    } else {
      const { error: insertError } = await admin.from("complaint_upvotes").insert({
        complaint_id: parsed.data.complaint_id,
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
