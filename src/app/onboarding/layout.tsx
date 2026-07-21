export const metadata = {
  title: "Bienvenido a Koontar — Onboarding",
  description: "Configura tu espacio financiero personal",
};

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh w-full bg-[#0D1B2A] text-[#E6EDF3] antialiased selection:bg-[#2EC486] selection:text-white flex flex-col justify-between overflow-x-hidden">
      {children}
    </div>
  );
}
