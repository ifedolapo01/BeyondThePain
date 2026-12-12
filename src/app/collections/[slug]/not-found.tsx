import Link from "next/link";

export default function CollectionNotFound() {
  return (
    <div className="text-center pt-24 min-h-[50vh] px-6">
      <h1 className="text-2xl font-bold">This collection isn&apos;t available</h1>
      <p className="text-gray-700 mt-2">It may have been moved, or it isn&apos;t published yet.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/collections" className="px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover">
          See all collections
        </Link>
        <Link href="/stories" className="px-6 py-3 rounded-full border border-gray-300 text-gray-800 font-semibold hover:border-gray-500">
          Browse all stories
        </Link>
      </div>
    </div>
  );
}
