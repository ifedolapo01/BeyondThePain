import Link from "next/link";

export default function InitiativeNotFound() {
  return (
    <div className="text-center pt-24 min-h-[50vh] px-6">
      <h1 className="text-2xl font-bold">This listing isn&apos;t available</h1>
      <p className="text-gray-700 mt-2">It may have been removed, or it isn&apos;t published yet.</p>
      <Link href="/awareness" className="inline-block mt-6 px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover">
        See awareness and events
      </Link>
    </div>
  );
}
