'use server'

import bcrypt from "bcryptjs"
import { createClient } from "@/lib/supabase/server"

export async function signUp(email: string, password: string) {
  const supabase = await createClient()

  const passwordHash = await bcrypt.hash(password, 10)

  const {data, error }= await supabase.auth.signUp({
    email, password
  })

  if(error) throw error

  const randomUsername = await generateUniqueUsername(supabase)

  const {error: dbError} = await supabase.from('users').insert({id: data.user!.id, email, password_hash: passwordHash, random_username: randomUsername})

  if(dbError) throw dbError
  return {user: data.user, username: randomUsername}
}

async function generateUniqueUsername(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string> {
  let username: string = ''
  let exists = true
  let attempts = 0
  
  while (exists && attempts < 10) {
    const random = Math.random().toString(36).substring(2, 8).toUpperCase()
    username = `Anonymous_${random}`
    
    const { data } = await supabase
      .from('users')
      .select('id')
      .eq('random_username', username)
      .single()
    
    exists = !!data
    attempts++
  }
  if (!username) throw new Error('Failed to generate unique username')
  return username
}
