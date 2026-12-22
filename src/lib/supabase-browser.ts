import { PostgrestClient } from "@supabase/postgrest-js";
type Account = {id:string;email:string};
async function account(action:string,body?:object):Promise<{data:{user:Account|null;session:{user:Account}|null};error:{message:string}|null}> {
  const res=await fetch("/api/account/"+action,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,cache:"no-store"});
  if(!res.ok) throw new Error("network error");
  return res.json();
}
export function sb(){
  const url=typeof window==="undefined"?"http://localhost":window.location.origin;
  const client=new PostgrestClient(url+"/api/store");
  return Object.assign(client,{auth:{getSession:()=>account("session"),signInWithPassword:(body:object)=>account("login",body),signUp:(body:object)=>account("signup",body),signOut:()=>account("logout",{})}});
}
export async function sessionUser() {
  const { data } = await sb().auth.getSession();
  return { user: data.session?.user ?? null };
}

/**
 * Migration helper: if user previously had mock items in localStorage from offline mode,
 * migrate them into their real Supabase account under user.id.
 */
export async function migrateLocalDataToSupabase(userId: string): Promise<{ migratedHabits: number; migratedTodos: number }> {
  if (typeof window === "undefined" || !userId) return { migratedHabits: 0, migratedTodos: 0 };
  const db = sb();
  let migratedHabits = 0;
  let migratedTodos = 0;

  try {
    // 1. Habits
    const rawHabits = localStorage.getItem("habitly_mock_habits");
    if (rawHabits) {
      const items = JSON.parse(rawHabits);
      if (Array.isArray(items) && items.length > 0) {
        for (const h of items) {
          const { error } = await db.from("habits").insert({
            user_id: userId,
            name: h.name,
            monthly_target: h.monthly_target || null,
            color: h.color || "#5B3DF5",
            sort: h.sort || 0,
            archived: Boolean(h.archived),
          });
          if (!error) migratedHabits++;
        }
      }
      localStorage.removeItem("habitly_mock_habits");
    }

    // 2. Todos
    const rawTodos = localStorage.getItem("habitly_mock_todos");
    if (rawTodos) {
      const items = JSON.parse(rawTodos);
      if (Array.isArray(items) && items.length > 0) {
        for (const t of items) {
          const { error } = await db.from("todos").insert({
            user_id: userId,
            day: t.day,
            title: t.title,
            done: Boolean(t.done),
            remind_time: t.remind_time || null,
            remind_date: t.remind_date || null,
            event_type: t.event_type || null,
            duration_minutes: t.duration_minutes || null,
          });
          if (!error) migratedTodos++;
        }
      }
      localStorage.removeItem("habitly_mock_todos");
    }

    // 3. Clean up other mock keys
    localStorage.removeItem("habitly_mock_goals");
    localStorage.removeItem("habitly_mock_habit_logs");
    localStorage.removeItem("habitly_mock_habit_targets");
    localStorage.removeItem("habitly_mock_user_settings");
    localStorage.removeItem("habitly_mock_user_email");
  } catch (err) {
    console.error("Migration error:", err);
  }

  return { migratedHabits, migratedTodos };
}
