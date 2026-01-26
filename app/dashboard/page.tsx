import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardPage() {
  const supabase = await createClient()
  
  // Fetch active chatrooms
  const { data: chatrooms } = await supabase
    .from('chatrooms')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(10)

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Chatrooms</h2>
        <Link
          href="/dashboard/chatrooms/new"
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          Create Chatroom
        </Link>
      </div>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {chatrooms?.map((room) => (
          <Link
            key={room.id}
            href={`/dashboard/chatroom/${room.id}`}
            className="p-6 bg-white rounded-lg shadow hover:shadow-md transition"
          >
            <h3 className="font-semibold text-lg mb-2">{room.topic}</h3>
            {room.description && (
              <p className="text-sm text-gray-600 mb-4">{room.description}</p>
            )}
            <p className="text-xs text-gray-400">
              Created {new Date(room.created_at).toLocaleDateString()}
            </p>
          </Link>
        ))}
      </div>

      {chatrooms?.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <p>No chatrooms yet. Create the first one!</p>
        </div>
      )}
    </div>
  )
}