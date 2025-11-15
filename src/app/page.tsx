
import AppContent from "@/components/AppContent";
import { initialTests } from "@/lib/constants";

// This data is now static. All dynamic data is fetched via Firestore hooks inside AppContent.
const initialData = {
  initialCustomTests: initialTests,
  error: null
};

export default async function Home() {
  return (
    <AppContent
      initialCustomTests={initialData.initialCustomTests}
      error={initialData.error}
    />
  );
}
