export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="z-10 max-w-5xl w-full items-center justify-between font-mono text-sm">
        <h1 className="text-4xl font-bold text-center mb-8">
          QuantWebApp
        </h1>
        <p className="text-center text-muted-foreground mb-4">
          Quantitative Trading Platform with Real-time Market Data
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
          <div className="border rounded-lg p-6 hover:border-primary transition-colors">
            <h3 className="font-semibold mb-2">Market Data</h3>
            <p className="text-sm text-muted-foreground">
              Real-time quotes and historical data from Upstox API
            </p>
          </div>
          <div className="border rounded-lg p-6 hover:border-primary transition-colors">
            <h3 className="font-semibold mb-2">Sentiment Analysis</h3>
            <p className="text-sm text-muted-foreground">
              AI-powered sentiment analysis using Gemini 2.5 Flash-Lite
            </p>
          </div>
          <div className="border rounded-lg p-6 hover:border-primary transition-colors">
            <h3 className="font-semibold mb-2">Portfolio Management</h3>
            <p className="text-sm text-muted-foreground">
              Track positions and performance in real-time
            </p>
          </div>
        </div>
        <div className="mt-12 text-center">
          <p className="text-sm text-muted-foreground">
            Foundation setup complete. Ready for feature implementation.
          </p>
        </div>
      </div>
    </main>
  );
}
