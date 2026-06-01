"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Check, Info } from "lucide-react";
import { Button } from "@/components/ui/button";

const pricingTiers = [
  {
    name: "Free Tier",
    priceInr: "₹0",
    priceUsd: "$0",
    billingCycle: "",
    yearlyInr: "",
    yearlyUsd: "",
    features: [
      "1 Project",
      "50 AI credits / month",
      "No Advanced AI features",
    ],
  },
  {
    name: "Pro Tier",
    priceInr: "₹799",
    priceUsd: "$9",
    billingCycle: "per month",
    yearlyInr: "₹7,990",
    yearlyUsd: "$90",
    features: [
      "Up to 5 projects",
      "500 AI credits",
      "Advanced AI Features",
    ],
    popular: true,
  },
  {
    name: "Power Tier",
    priceInr: "₹1499",
    priceUsd: "$15",
    billingCycle: "per month",
    yearlyInr: "₹14,990",
    yearlyUsd: "$150",
    features: [
      "Up to 10 Projects",
      "1200 Credits",
      "Advanced AI Features",
      "Advanced Agent Workflows",
    ],
  },
  {
    name: "Team Plan",
    priceInr: "₹1999",
    priceUsd: "$24",
    billingCycle: "per month",
    yearlyInr: "₹19,990",
    yearlyUsd: "$240",
    features: [
      "Up to 10 Projects",
      "2000 Credits",
      "Advanced AI Features",
      "Internal Messages",
      "AI Role based Assignment",
      "Team Collaboration",
      "Up to 5 users",
    ],
  },
];

const addons = [
  {
    name: "Extra user",
    priceInr: "₹300",
    priceUsd: "$4",
    billingCycle: "per user/month",
  },
  {
    name: "100 credits",
    priceInr: "₹199",
    priceUsd: "$2",
    billingCycle: "",
  },
  {
    name: "250 credits",
    priceInr: "₹399",
    priceUsd: "$5",
    billingCycle: "",
  },
  {
    name: "600 credits",
    priceInr: "₹799",
    priceUsd: "$10",
    billingCycle: "",
  },
];

export default function PricingPage() {
  const [isIndia, setIsIndia] = useState<boolean>(false);
  const [isYearly, setIsYearly] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    // Detect location using IPAPI
    const fetchLocation = async () => {
      try {
        const response = await fetch("https://ipapi.co/json/");
        const data = await response.json();
        if (data.country_code === "IN") {
          setIsIndia(true);
        }
      } catch (error) {
        console.error("Failed to fetch location:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchLocation();
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-between w-full overflow-hidden relative bg-background transition-colors duration-300">
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-[-1]">
        <div className="absolute top-1/4 -left-20 w-[40rem] h-[40rem] bg-marmot-orange/10 rounded-full blur-[100px] animate-blob" />
        <div className="absolute top-3/4 right-0 w-[50rem] h-[50rem] bg-marmot-orange/5 rounded-full blur-[120px] animate-blob" style={{ animationDelay: '2s' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60rem] h-[60rem] bg-[#F5E6D3]/10 dark:bg-[#F5E6D3]/5 rounded-full blur-[150px] animate-blob mix-blend-multiply dark:mix-blend-lighten" style={{ animationDelay: '5s' }} />
      </div>

      <Navbar />

      <div className="w-full relative z-0 pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h1 className="text-4xl md:text-6xl font-heading font-bold mb-6 text-foreground">
            Simple, <span className="text-marmot-orange">transparent</span> pricing
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10">
            Choose the perfect plan for your needs. Always know what you&apos;ll pay.
          </p>

          <div className="flex items-center justify-center gap-4">
            <span className={`text-sm font-medium ${!isYearly ? "text-foreground" : "text-muted-foreground"}`}>Monthly</span>
            <button 
              onClick={() => setIsYearly(!isYearly)}
              className="relative inline-flex h-7 w-14 items-center rounded-full bg-marmot-border transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-marmot-orange focus:ring-offset-2 focus:ring-offset-background"
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform duration-300 ${
                  isYearly ? "translate-x-8 bg-marmot-orange" : "translate-x-1"
                }`}
              />
            </button>
            <span className={`text-sm font-medium ${isYearly ? "text-foreground" : "text-muted-foreground"}`}>
              Yearly <span className="text-marmot-orange text-xs font-bold bg-marmot-orange/10 px-2 py-0.5 rounded-full ml-1">Save 16%</span>
            </span>
          </div>
        </motion.div>

        {!isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-20">
            {pricingTiers.map((tier, index) => (
              <motion.div
                key={tier.name}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className={`relative flex flex-col p-8 rounded-3xl border bg-card text-card-foreground shadow-sm transition-all duration-300 hover:shadow-xl hover:-translate-y-1 ${
                  tier.popular ? "border-marmot-orange shadow-marmot-orange/10 scale-105 z-10" : "border-border"
                }`}
              >
                {tier.popular && (
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-marmot-orange text-white text-xs font-bold px-4 py-1 rounded-full uppercase tracking-widest">
                    Most Popular
                  </div>
                )}
                
                <div className="mb-6">
                  <h3 className="text-2xl font-heading font-bold mb-2">{tier.name}</h3>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold">
                      {isIndia 
                        ? (isYearly && tier.yearlyInr ? tier.yearlyInr : tier.priceInr) 
                        : (isYearly && tier.yearlyUsd ? tier.yearlyUsd : tier.priceUsd)
                      }
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {isYearly && tier.yearlyInr ? "/ year" : tier.billingCycle}
                    </span>
                  </div>
                </div>

                <ul className="space-y-4 mb-8 flex-1">
                  {tier.features.map((feature, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <div className="flex-shrink-0 mt-0.5 bg-marmot-orange/10 p-1 rounded-full">
                        <Check className="w-3 h-3 text-marmot-orange stroke-[3]" />
                      </div>
                      <span className="text-sm font-medium text-foreground/80">{feature}</span>
                    </li>
                  ))}
                </ul>

                <Button 
                  className={`w-full py-6 rounded-xl font-semibold text-base transition-all ${
                    tier.popular 
                      ? "bg-marmot-orange hover:bg-marmot-orange/90 text-white shadow-lg hover:shadow-marmot-orange/30" 
                      : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  }`}
                >
                  Get Started
                </Button>
              </motion.div>
            ))}
          </div>
        )}

        {!isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="max-w-3xl mx-auto bg-card border border-border rounded-3xl p-8 md:p-10 shadow-sm"
          >
            <div className="flex items-center gap-3 mb-6">
              <h2 className="text-2xl font-heading font-bold">Add-ons</h2>
              <Info className="w-5 h-5 text-muted-foreground" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {addons.map((addon, index) => (
                <div key={index} className="flex flex-col p-6 rounded-2xl bg-card border border-border shadow-sm hover:shadow-md transition-shadow">
                  <div className="mb-2">
                    <span className="font-semibold text-foreground text-lg">{addon.name}</span>
                  </div>
                  <div className="mb-6">
                    <span className="font-bold text-2xl text-foreground">
                      {isIndia ? addon.priceInr : addon.priceUsd}
                    </span>
                    {addon.billingCycle && (
                      <span className="text-xs text-muted-foreground block mt-1">
                        {addon.billingCycle}
                      </span>
                    )}
                  </div>
                  <Button className="w-full mt-auto bg-transparent border border-marmot-orange text-marmot-orange hover:bg-marmot-orange hover:text-white transition-colors">
                    Buy
                  </Button>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      <div className="w-full bg-card border-t border-border mt-auto relative z-10">
         <Footer />
      </div>
    </main>
  );
}
