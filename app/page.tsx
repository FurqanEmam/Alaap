import Link from 'next/link'

export default function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold">Fau Alaap</h1>
        <p className="text-black">Anonymous Chat Platform</p>
        <div className="space-x-4">
          <Link
            href="/signup"
            className="inline-block px-6 py-2 bg-blue-600 text-black rounded-md hover:bg-blue-700"
          >
            Get Started
          </Link>
          <Link
            href="/signin"
            className="inline-block px-6 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Sign In
          </Link>
        </div>
      </div>
    </div>
  )
}