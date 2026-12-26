import React, { useState, useEffect, useRef, useCallback } from "react";
import { isConnectionError } from "@/lib/offline/connection";
import { useConnected } from "@/lib/offline/store";
import { Html5Qrcode } from "html5-qrcode";
import {
  ScanLine,
  CheckCircle2,
  Check,
  XCircle,
  RefreshCcw,
  PlayCircle,
  StopCircle,
  Loader2,
  X,
  CameraOff,
  AlertCircle,
  AlertTriangle,
  CreditCard,
  ArrowRight,
  Keyboard,
} from "lucide-react";
import { fetchApi } from "../lib/api";
import PhoneInput from "react-phone-number-input";
import { tidyPhone } from "@/lib/tidy-phone";
import "react-phone-number-input/style.css";
import { detectCountryCode, getInitialCountryIso } from "../lib/country-codes";
import { useLocation } from "./LocationContext";
import { useBranchZone } from "@/hooks/useBranchZone";
import { formatBranchTime } from "@/lib/branch-time";
import { toast } from "sonner";
import { ConfirmModal } from "./modals/ConfirmModal";
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Notice,
  Switch,
  Tabs,
} from "@/components/ui";
import { cn } from "@/lib/utils";

type ScannerStatus =
  "idle" | "scanning" | "processing" | "approved" | "rejected" | "error";

interface ValidationResult {
  valid: boolean;
  status: string;
  reason?: string;
  tokenId?: string;
  displayId?: string;
  customerName?: string;
  queueName?: string;
  locationName?: string;
  serviceBooked?: string;
  position?: number;
  purpose?: string;
  phone?: string;
  joinedAt?: string;
  queueId?: string;
  isAppointment?: boolean;
  scheduledFor?: string;
  checkedIn?: boolean;
  activeStep?: AnyFixMe;
  completedSteps?: AnyFixMe[];
  lastCompletedStep?: AnyFixMe;
  allSteps?: AnyFixMe[];
  isCompleted?: boolean;
  isPast?: boolean;
  isFuture?: boolean;
  canOverride?: boolean;
  metadata?: AnyFixMe;
  selectedItems?: AnyFixMe[];
  paymentSummary?: {
    isPaid: boolean;
    isPendingCounter: boolean;
    status: string;
    amount: number;
    currency: string;
    method: string;
    receiptUrl?: string | null;
    paidAt?: string | null;
  } | null;
  pendingCounterPayment?: {
    id: string;
    amount: number;
    currency: string;
    method: string;
    description?: string;
  } | null;
}

// A ticket we could not look up must never read as a refused one.
const NOT_CHECKED = "Not checked";
const NOT_CHECKED_REASON =
  "There is no connection, so this ticket was not checked. It may be fine. Try again, or find the person on the service desk.";

const SCANNER_CONFIG = {
  fps: 12,
  qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
    const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
    const size = Math.floor(minEdge * 0.7);
    return { width: Math.max(150, size), height: Math.max(150, size) };
  },
  rememberLastUsedCamera: true,
};

export function ScannerInterface({
  mode = "modal",
  onClose,
  onScanSuccess,
}: {
  mode?: "modal" | "page";
  onClose?: () => void;
  onScanSuccess: (data: AnyFixMe) => void;
}) {
  const { activeLocationId } = useLocation();
  const connected = useConnected();
  const [continuousMode, setContinuousMode] = useState(true); // Default ON
  const [scannerStatus, setScannerStatus] = useState<ScannerStatus>("idle");
  const [validationResult, setValidationResult] =
    useState<ValidationResult | null>(null);
  const branchTimezone = useBranchZone((validationResult as AnyFixMe)?.locationId);
  const [error, setError] = useState<string | null>(null);
  const [selectedCamera, setSelectedCamera] = useState<string>("");
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>(
    [],
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [useFrontCamera, setUseFrontCamera] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [hasCheckedCameras, setHasCheckedCameras] = useState(false);
  const [manualTokenId, setManualTokenId] = useState("");
  const [manualProcessing, setManualProcessing] = useState(false);
  const [outcomePrompt, setOutcomePrompt] = useState<string | null>(null);
  const [lookupTab, setLookupTab] = useState<"token" | "phone">("token");

  const [defaultCountry, setDefaultCountry] = useState<AnyFixMe>(
    () =>
      (typeof window !== "undefined" && localStorage.getItem("qmova_scanner_country")) ||
      getInitialCountryIso(),
  );

  useEffect(() => {
    if (localStorage.getItem("qmova_scanner_country")) return;
    detectCountryCode().then((country: AnyFixMe) => {
      if (country) setDefaultCountry(country.country);
    });
  }, []);
  const [manualPhone, setManualPhone] = useState("");
  const [phoneProcessing, setPhoneProcessing] = useState(false);
  const [showSkipConfirm, setShowSkipConfirm] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanTimeRef = useRef<number>(0);
  const manualStopRef = useRef(false);
  const idleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const resultContainerRef = useRef<HTMLDivElement>(null);
  const DEBOUNCE_TIME = 1000;
  const IDLE_TIMEOUT_MS = 10000;

  const resetIdleTimer = () => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(async () => {
      idleTimerRef.current = null;
      manualStopRef.current = true;
      if (scannerRef.current) {
        try {
          await scannerRef.current.stop();
        } catch {
          // ignore stop errors when page is leaving
        }
        scannerRef.current = null;
      }
      setScannerStatus("idle");
    }, IDLE_TIMEOUT_MS);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (event: PromiseRejectionEvent) => {
      const message =
        event.reason instanceof Error
          ? event.reason.message
          : String(event.reason);
      if (
        message.includes("play()") &&
        message.includes("removed from the document")
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener("unhandledrejection", handler);
    return () => window.removeEventListener("unhandledrejection", handler);
  }, []);

  const getCameras = useCallback(async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        setError(
          "Camera API not supported in this browser or over insecure connection.",
        );
        setHasCheckedCameras(true);
        return;
      }

      let devices: MediaDeviceInfo[] = [];
      try {
        devices = await navigator.mediaDevices.enumerateDevices();
      } catch (enumErr) {
        console.warn("Error enumerating devices:", enumErr);
      }
      let videoDevices = devices.filter(
        (device) => device.kind === "videoinput",
      );

      if (
        videoDevices.length === 0 ||
        (videoDevices.length > 0 && !videoDevices[0].label)
      ) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: true,
          });
          stream.getTracks().forEach((track) => track.stop());
          devices = await navigator.mediaDevices.enumerateDevices();
          videoDevices = devices.filter(
            (device) => device.kind === "videoinput",
          );
        } catch (e: AnyFixMe) {
          const isNotFound =
            e?.name === "NotFoundError" ||
            String(e?.message || e).includes("Requested device not found");
          if (isNotFound) {
            setError(
              "No camera device detected on this system. You can enter ticket IDs manually.",
            );
            setAvailableCameras([]);
            setHasCheckedCameras(true);
            return;
          }
          console.warn(
            "Initial camera permission request failed or denied:",
            e,
          );
        }
      }

      const sortedCameras = [...videoDevices].sort((a, b) => {
        const aIsFront = a.label.toLowerCase().includes("front");
        const bIsFront = b.label.toLowerCase().includes("front");
        return aIsFront === bIsFront ? 0 : aIsFront ? 1 : -1;
      });

      setAvailableCameras(sortedCameras);

      if (sortedCameras.length > 0) {
        const defaultCamera = useFrontCamera
          ? sortedCameras.find((c) =>
              c.label.toLowerCase().includes("front"),
            ) || sortedCameras[0]
          : sortedCameras.find(
              (c) => !c.label.toLowerCase().includes("front"),
            ) || sortedCameras[0];
        setSelectedCamera(defaultCamera?.deviceId || sortedCameras[0].deviceId);
      } else {
        setError(
          "No camera device detected on this system. You can enter ticket IDs manually.",
        );
      }
    } catch (err: AnyFixMe) {
      const isNotFound =
        err?.name === "NotFoundError" ||
        String(err?.message || err).includes("Requested device not found");
      if (isNotFound) {
        setError(
          "No camera device detected on this system. You can enter ticket IDs manually.",
        );
      } else {
        setError("Unable to access camera. Please check permissions.");
      }
    } finally {
      setHasCheckedCameras(true);
    }
  }, [useFrontCamera]);

  const requestCameraPermission = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      await getCameras();
    } catch (e: AnyFixMe) {
      const isNotFound =
        e?.name === "NotFoundError" ||
        String(e?.message || e).includes("Requested device not found");
      if (isNotFound) {
        setError(
          "No camera device detected on this system. You can enter ticket IDs manually.",
        );
      } else {
        setError(
          "Camera permission denied. Please allow camera access and try again.",
        );
      }
    }
  }, [getCameras]);

  const initializeScanner = useCallback(async () => {
    if (scannerRef.current || manualStopRef.current) return;

    if (hasCheckedCameras && availableCameras.length === 0 && !selectedCamera) {
      setError(
        "No camera device detected on this system. You can enter ticket IDs manually.",
      );
      return;
    }

    setIsInitializing(true);
    setError(null);

    try {
      const html5QrCode = new Html5Qrcode("reader");
      const config = { ...SCANNER_CONFIG };

      const onScanSuccess = async (decodedText: string) => {
        const now = Date.now();
        if (now - lastScanTimeRef.current < DEBOUNCE_TIME) return;
        lastScanTimeRef.current = now;

        if (isProcessing) return;
        setIsProcessing(true);
        setScannerStatus("processing");

        try {
          await html5QrCode.pause();

          if (idleTimerRef.current) {
            clearTimeout(idleTimerRef.current);
            idleTimerRef.current = null;
          }

          if (!decodedText || decodedText.trim().length === 0) {
            throw new Error("Invalid QR code format");
          }

          const result = await fetchApi("/visits/validate", {
            method: "POST",
            body: JSON.stringify({
              tokenId: decodedText,
              locationId:
                activeLocationId === "all" ? undefined : activeLocationId,
            }),
          });

          const validationResult: ValidationResult = {
            valid: result.valid,
            status: result.status,
            reason: result.reason,
            tokenId: result.tokenId || result.id || decodedText,
            displayId: result.displayId || decodedText,
            customerName: result.customerName,
            queueName: result.queueName,
            locationName: result.locationName,
            serviceBooked: result.serviceBooked,
            purpose: result.purpose,
            phone: result.phone,
            joinedAt: result.joinedAt,
            queueId: result.queueId,
            isAppointment: result.isAppointment,
            scheduledFor: result.scheduledFor,
            checkedIn: result.checkedIn,
            activeStep: result.activeStep,
            completedSteps: result.completedSteps,
            lastCompletedStep: result.lastCompletedStep,
            allSteps: result.allSteps,
            isCompleted: result.isCompleted,
            isPast: result.isPast,
            isFuture: result.isFuture,
            canOverride: result.canOverride,
            metadata: result.metadata,
            selectedItems:
              result.selectedItems ||
              result.metadata?.selectedItems ||
              result.metadata?.orderItems ||
              result.metadata?.cart ||
              result.activeStep?.selectedItems ||
              [],
            paymentSummary: result.paymentSummary || null,
            pendingCounterPayment: result.pendingCounterPayment || null,
          };

          setValidationResult(validationResult);
          setScannerStatus(validationResult.valid ? "approved" : "rejected");

          setTimeout(() => {
            setScannerStatus("scanning");
            try {
              html5QrCode.resume();
            } catch (e) {
              console.error(e);
            }
            resetIdleTimer();
          }, 3000);
        } catch (e: unknown) {
          let status = "Invalid QR Code";
          let reason = "Unknown error";
          if (e instanceof Error) {
            reason = e.message;
            status = "Rejected";
          }
          if (isConnectionError(e)) {
            status = NOT_CHECKED;
            reason = NOT_CHECKED_REASON;
          }

          setValidationResult({
            valid: false,
            status,
            reason,
            tokenId: decodedText,
          });
          setScannerStatus("rejected");

          setTimeout(() => {
            setScannerStatus("scanning");
            try {
              html5QrCode.resume();
            } catch (e) {
              console.error(e);
            }
            resetIdleTimer();
          }, 3000);
        } finally {
          setIsProcessing(false);
        }
      };

      const onScanFailure = (_error: unknown) => {
        // Ignore normal scan errors
      };

      try {
        if (selectedCamera) {
          await html5QrCode.start(
            selectedCamera,
            config,
            onScanSuccess,
            onScanFailure,
          );
        } else {
          throw new Error("No selected camera ID, trying facingMode fallback");
        }
      } catch (primaryErr: AnyFixMe) {
        const isNotFound =
          primaryErr?.name === "NotFoundError" ||
          String(primaryErr?.message || primaryErr).includes(
            "Requested device not found",
          );
        if (isNotFound) {
          throw primaryErr;
        }
        console.warn(
          "Failed starting with selectedCamera ID, falling back to facingMode:",
          primaryErr,
        );
        try {
          await html5QrCode.start(
            { facingMode: useFrontCamera ? "user" : "environment" },
            config,
            onScanSuccess,
            onScanFailure,
          );
        } catch (secondaryErr: AnyFixMe) {
          const isSecNotFound =
            secondaryErr?.name === "NotFoundError" ||
            String(secondaryErr?.message || secondaryErr).includes(
              "Requested device not found",
            );
          if (isSecNotFound) {
            throw secondaryErr;
          }
          console.warn(
            "Failed starting with environment facingMode, trying user/default webcam:",
            secondaryErr,
          );
          await html5QrCode.start(
            { facingMode: "user" },
            config,
            onScanSuccess,
            onScanFailure,
          );
        }
      }

      scannerRef.current = html5QrCode;
      setScannerStatus("scanning");
      resetIdleTimer();
    } catch (err: AnyFixMe) {
      const isNotFound =
        err?.name === "NotFoundError" ||
        String(err?.message || err).includes("Requested device not found");
      if (isNotFound) {
        setError(
          "No camera device detected on this system. You can enter ticket IDs manually.",
        );
        setScannerStatus("idle");
      } else {
        console.error("Final scanner initialization error:", err);
        setError(
          "Failed to initialize camera scanner. Please check permissions or select a different camera.",
        );
        setScannerStatus("error");
      }
    } finally {
      setIsInitializing(false);
    }
  }, [
    activeLocationId,
    selectedCamera,
    isProcessing,
    useFrontCamera,
    hasCheckedCameras,
    availableCameras.length,
  ]);

  const cleanupScanner = useCallback(async () => {
    if (scannerRef.current) {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      try {
        await scannerRef.current.stop();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
  }, []);

  const startScanning = useCallback(async () => {
    manualStopRef.current = false;
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    setError(null);
    setValidationResult(null);

    if (hasCheckedCameras && availableCameras.length === 0 && !selectedCamera) {
      setError(
        "No camera device detected on this system. You can enter ticket IDs manually.",
      );
      return;
    }

    if (!selectedCamera && availableCameras.length === 0) {
      try {
        await requestCameraPermission();
      } catch (e: AnyFixMe) {
        const isNotFound =
          e?.name === "NotFoundError" ||
          String(e?.message || e).includes("Requested device not found");
        if (isNotFound) {
          setError(
            "No camera device detected on this system. You can enter ticket IDs manually.",
          );
          return;
        }
        console.warn("Camera request failed:", e);
      }
    }
    await initializeScanner();
  }, [
    selectedCamera,
    availableCameras,
    initializeScanner,
    requestCameraPermission,
    hasCheckedCameras,
  ]);

  const stopScanning = useCallback(async () => {
    setIsInitializing(false);
    manualStopRef.current = true;
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    await cleanupScanner();
    setScannerStatus("idle");
  }, [cleanupScanner]);

  const validateManualToken = useCallback(async () => {
    if (!manualTokenId.trim()) {
      setError("Please enter a token ID");
      return;
    }

    setManualProcessing(true);
    setError(null);
    setValidationResult(null);
    setScannerStatus("processing");

    try {
      const result = await fetchApi("/visits/validate", {
        method: "POST",
        body: JSON.stringify({
          tokenId: manualTokenId.trim(),
          locationId: activeLocationId === "all" ? undefined : activeLocationId,
        }),
      });

      const validationResult: ValidationResult = {
        valid: result.valid,
        status: result.status,
        reason: result.reason,
        tokenId: result.tokenId || result.id || manualTokenId.trim(),
        displayId: result.displayId || manualTokenId.trim(),
        customerName: result.customerName,
        queueName: result.queueName,
        locationName: result.locationName,
        serviceBooked: result.serviceBooked,
        purpose: result.purpose,
        phone: result.phone,
        joinedAt: result.joinedAt,
        queueId: result.queueId,
        isAppointment: result.isAppointment,
        scheduledFor: result.scheduledFor,
        checkedIn: result.checkedIn,
        activeStep: result.activeStep,
        completedSteps: result.completedSteps,
        lastCompletedStep: result.lastCompletedStep,
        allSteps: result.allSteps,
        isCompleted: result.isCompleted,
        isPast: result.isPast,
        isFuture: result.isFuture,
        canOverride: result.canOverride,
        metadata: result.metadata,
        selectedItems:
          result.selectedItems ||
          result.metadata?.selectedItems ||
          result.metadata?.orderItems ||
          result.metadata?.cart ||
          result.activeStep?.selectedItems ||
          [],
        paymentSummary: result.paymentSummary || null,
        pendingCounterPayment: result.pendingCounterPayment || null,
      };

      setValidationResult(validationResult);
      setScannerStatus(validationResult.valid ? "approved" : "rejected");
    } catch (e: unknown) {
      let status = "Invalid Token";
      let reason = "Unknown error";

      if (e instanceof Error) {
        reason = e.message;
        status = "Rejected";
      }
          if (isConnectionError(e)) {
            status = NOT_CHECKED;
            reason = NOT_CHECKED_REASON;
          }

      setValidationResult({
        valid: false,
        status,
        reason,
        tokenId: manualTokenId.trim(),
      });
      setScannerStatus("rejected");
    } finally {
      setManualProcessing(false);
    }
  }, [manualTokenId, activeLocationId]);

  const handleCheckIn = useCallback(async () => {
    if (!validationResult?.tokenId) return;
    try {
      await fetchApi(`/visits/${validationResult.tokenId}/checkin`, {
        method: "POST",
      });
      setValidationResult((prev) =>
        prev ? { ...prev, checkedIn: true, status: "WAITING" } : prev,
      );

      if (continuousMode) {
        toast.success(
          `Checked in ${validationResult.customerName || "customer"} successfully!`,
        );
        // Reset scanner after 1.5s
        setTimeout(() => {
          setValidationResult(null);
          setScannerStatus("scanning");
        }, 1500);
      } else {
        onScanSuccess({
          ...validationResult,
          checkedIn: true,
          status: "WAITING",
        });
      }
    } catch (e: AnyFixMe) {
      toast.error(e.message || "Failed to check in");
    }
  }, [validationResult, onScanSuccess, continuousMode]);

  const handleEarlyCheckInOverride = useCallback(async () => {
    if (!validationResult?.tokenId) return;
    setManualProcessing(true);
    try {
      const result = await fetchApi("/visits/validate", {
        method: "POST",
        body: JSON.stringify({
          tokenId: validationResult.tokenId,
          locationId: activeLocationId === "all" ? undefined : activeLocationId,
          allowEarlyCheckIn: true,
        }),
      });

      if (result.valid) {
        await fetchApi(`/visits/${validationResult.tokenId}/checkin`, {
          method: "POST",
        });

        toast.success(
          `Early check-in approved for ${result.customerName || "customer"}!`,
        );

        const updatedResult: ValidationResult = {
          ...result,
          checkedIn: true,
          status: "WAITING",
        };
        setValidationResult(updatedResult);
        setScannerStatus("approved");

        if (continuousMode) {
          setTimeout(() => {
            setValidationResult(null);
            setScannerStatus("scanning");
          }, 2000);
        } else {
          onScanSuccess(updatedResult);
        }
      } else {
        toast.error(result.reason || "Early check-in not permitted");
      }
    } catch (e: AnyFixMe) {
      toast.error(e?.message || "Failed to override early check-in");
    } finally {
      setManualProcessing(false);
    }
  }, [validationResult, activeLocationId, continuousMode, onScanSuccess]);

  const executeAdvanceStep = useCallback(
    async (outcome: string) => {
      if (!validationResult?.activeStep?.id) return;
      try {
        // If it's a CHECKPOINT, we first activate it, then advance it.
        await fetchApi(
          `/visit-steps/${validationResult.activeStep.id}/activate`,
          { method: "POST" },
        );
        await fetchApi(
          `/visit-steps/${validationResult.activeStep.id}/advance`,
          { method: "POST", body: JSON.stringify({ outcome }) },
        );
        setValidationResult((prev) =>
          prev ? { ...prev, status: "Advanced" } : prev,
        );
        onScanSuccess({
          ...validationResult,
          checkedIn: true,
          status: "Advanced",
        });
      } catch (e: AnyFixMe) {
        toast.error(e.message || "Failed to advance step");
      } finally {
        setOutcomePrompt(null);
      }
    },
    [validationResult, onScanSuccess],
  );

  const handleAdvanceStep = useCallback(async () => {
    const options =
      validationResult?.activeStep?.templateStep?.outcomeOptions || [];
    if (options.length > 0 && validationResult?.activeStep?.id) {
      setOutcomePrompt(validationResult.activeStep.id);
    } else {
      executeAdvanceStep("Cleared");
    }
  }, [validationResult, executeAdvanceStep]);

  const handleSkipStep = useCallback(async () => {
    if (!validationResult?.activeStep?.id) return;
    setIsSkipping(true);
    try {
      await fetchApi(`/visit-steps/${validationResult.activeStep.id}/skip`, {
        method: "POST",
      });
      setValidationResult((prev) =>
        prev ? { ...prev, status: "Skipped" } : prev,
      );
      onScanSuccess({
        ...validationResult,
        checkedIn: true,
        status: "Skipped",
      });
      setShowSkipConfirm(false);
    } catch (e: AnyFixMe) {
      toast.error(e.message || "Failed to skip step");
    } finally {
      setIsSkipping(false);
    }
  }, [validationResult, onScanSuccess]);

  const handleRedeem = useCallback(
    async (quantity: number) => {
      if (!validationResult?.activeStep?.id) return;
      try {
        await fetchApi(
          `/visit-steps/${validationResult.activeStep.id}/redeem`,
          {
            method: "POST",
            body: JSON.stringify({ quantity, notes: "Redeemed via scanner" }),
          },
        );
        // Re-validate to get updated state
        validateManualToken();
      } catch (e: AnyFixMe) {
        toast.error(e.message || "Failed to redeem");
      }
    },
    [validationResult, validateManualToken],
  );

  const lookupByPhone = useCallback(async () => {
    if (!manualPhone.trim()) {
      setError("Please enter a phone number");
      return;
    }
    setPhoneProcessing(true);
    setError(null);
    setValidationResult(null);
    setScannerStatus("processing");
    try {
      const result = await fetchApi(
        `/customers/by-phone?phone=${encodeURIComponent(manualPhone.trim())}`,
      );
      if (!result) throw new Error("No customer found with this phone number");
      
      const latest = result.visits?.[0];
      if (latest?.id) {
        try {
          const validation = await fetchApi("/visits/validate", {
            method: "POST",
            body: JSON.stringify({
              tokenId: latest.id,
              locationId: activeLocationId === "all" ? undefined : activeLocationId,
            }),
          });
          const fullResult: ValidationResult = {
            ...validation,
            customerName: validation.customerName || result.name || "Unknown",
            phone: result.phone || validation.phone,
            displayId: validation.displayId || latest.displayId,
          };
          setValidationResult(fullResult);
          setScannerStatus(fullResult.valid ? "approved" : "rejected");
          return;
        } catch (err) {
          if (isConnectionError(err)) throw err;
          // If validate call fails, fall back to building result directly from visit record
        }
      }

      setValidationResult({
        valid: true,
        status: latest ? (latest.currentState || "FOUND") : "REGISTERED",
        tokenId: latest?.id || result.id,
        displayId: latest?.displayId,
        customerName: result.name || "Unknown",
        queueName: latest?.queue?.name || "No Active Queue",
        locationName: latest?.queue?.location?.name || latest?.location?.name || "—",
        serviceBooked: latest?.service?.name || "—",
        phone: result.phone,
        joinedAt: latest?.createdAt || result.createdAt,
        queueId: latest?.queueId,
        isAppointment: !!latest?.appointmentId || latest?.source === "APPOINTMENT",
        scheduledFor: latest?.scheduledTime,
        checkedIn: latest?.currentState === "CHECKED_IN" || latest?.currentState === "IN_SERVICE" || !!latest?.checkInTime,
        allSteps: latest?.visitSteps || [],
      });
      setScannerStatus("approved");
    } catch (e: AnyFixMe) {
      setValidationResult({
        valid: false,
        status: isConnectionError(e) ? NOT_CHECKED : "Not Found",
        reason: isConnectionError(e)
          ? NOT_CHECKED_REASON
          : e?.message || "No customer found with this phone number.",
        tokenId: manualPhone.trim(),
      });
      setScannerStatus("rejected");
    } finally {
      setPhoneProcessing(false);
    }
  }, [manualPhone, activeLocationId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- camera enumeration starts on mount and reports progress in state
    getCameras();
    return () => {
      cleanupScanner();
    };
  }, [getCameras, cleanupScanner]);

  useEffect(() => {
    if (validationResult && resultContainerRef.current) {
      resultContainerRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [validationResult]);

  useEffect(() => {
    if (
      hasCheckedCameras &&
      (availableCameras.length > 0 || selectedCamera) &&
      scannerStatus === "idle" &&
      !manualStopRef.current
    ) {
      const timer = setTimeout(() => {
        startScanning();
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [
    hasCheckedCameras,
    availableCameras.length,
    selectedCamera,
    scannerStatus,
    startScanning,
  ]);

  // Keep the selected camera on the side (front or back) the user asked for.
  if (availableCameras.length > 0) {
    const newCamera = useFrontCamera
      ? availableCameras.find((c) => c.label.toLowerCase().includes("front"))
      : availableCameras.find((c) => !c.label.toLowerCase().includes("front"));
    if (newCamera && newCamera.deviceId !== selectedCamera) {
      setSelectedCamera(newCamera.deviceId);
    }
  }

  const noCameraDetected = hasCheckedCameras && availableCameras.length === 0 && !isInitializing;

  const manualLookupForm = (
    <div className="space-y-3">
      {!connected && (
        <Notice tone="warning" title="No connection">
          Tickets cannot be checked right now. The service desk still shows the last queue, and you can call, start and
          complete people from there.
        </Notice>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-on-surface">Manual Check-In Lookup</span>
        <span className="hidden text-xs text-on-surface-variant sm:inline">
          Press Enter to verify
        </span>
      </div>

      <Tabs<"token" | "phone">
        variant="pills"
        value={lookupTab}
        onChange={(t) => {
          setLookupTab(t);
          setError(null);
        }}
        className="grid w-full grid-cols-2"
        items={[
          { id: "token", label: "Token ID" },
          { id: "phone", label: "Phone Number" },
        ]}
      />

      {lookupTab === "token" ? (
        <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col">
          <Input
            type="text"
            autoFocus
            value={manualTokenId}
            onChange={(e) => setManualTokenId(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") validateManualToken();
            }}
            className="h-10 font-mono sm:flex-1 lg:flex-none"
            placeholder="Enter Ticket ID (e.g. Q001, A-001)"
          />
          <Button
            type="button"
            onClick={validateManualToken}
            disabled={manualProcessing || manualTokenId.trim().length === 0}
            loading={manualProcessing}
            className="w-full sm:w-auto lg:w-full shrink-0"
          >
            Lookup by Token
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col">
          <div className="sm:flex-1 lg:flex-none">
            <PhoneInput
              international
              defaultCountry={defaultCountry}
              onCountryChange={(country) => {
                if (country) setDefaultCountry(country);
              }}
              value={manualPhone}
              onChange={(value) => setManualPhone(tidyPhone(value, defaultCountry))}
              onKeyDown={(e: AnyFixMe) => {
                if (e.key === "Enter") lookupByPhone();
              }}
              className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20"
              aria-label="Phone number"
              placeholder="Phone number"
            />
          </div>
          <Button
            type="button"
            onClick={lookupByPhone}
            disabled={phoneProcessing || manualPhone.trim().length < 3}
            loading={phoneProcessing}
            className="w-full sm:w-auto lg:w-full shrink-0"
          >
            Lookup by Phone
          </Button>
        </div>
      )}
    </div>
  );

  const cameraStatusCard = (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-on-surface-variant">
          <CameraOff className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-on-surface">No Camera Detected</p>
          <p className="truncate text-xs text-on-surface-variant">
            USB / keyboard barcode scanners type straight into Token ID.
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() => getCameras()}
        className="shrink-0"
      >
        <RefreshCcw className="size-3.5" />
        Retry
      </Button>
    </div>
  );

  const innerContent = (
    <>
      <div
        className={cn(
          "flex w-full flex-col overflow-hidden bg-card",
          mode === "page"
            ? "flex-1 min-h-0 rounded-xl border border-border shadow-xs"
            : "max-h-[90dvh]",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-muted/40 px-3.5 py-2.5 sm:px-4 shrink-0">
          <div className="flex min-w-0 items-center gap-2.5">
            {mode === "modal" ? (
              <h2 className="flex items-center gap-2 text-sm font-semibold text-on-surface sm:text-base">
                <ScanLine className="size-4 text-primary" />
                Quick Check-In
              </h2>
            ) : (
              <>
                <Badge
                  tone={
                    scannerStatus === "scanning"
                      ? "success"
                      : noCameraDetected
                        ? "neutral"
                        : "info"
                  }
                  dot={scannerStatus === "scanning"}
                  size="sm"
                >
                  {scannerStatus === "scanning"
                    ? "Camera Live"
                    : noCameraDetected
                      ? "Keyboard / USB Scanner"
                      : isInitializing
                        ? "Starting Camera"
                        : "Ready"}
                </Badge>
                <span className="hidden truncate text-xs text-on-surface-variant md:inline">
                  Scan customer QR passes, booking codes, or phone numbers to check in arrivals.
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1 shadow-xs">
              <span className="text-xs font-medium text-on-surface">Continuous Mode</span>
              <Switch
                checked={continuousMode}
                onCheckedChange={setContinuousMode}
                aria-label="Continuous Mode"
              />
            </label>
            {onClose && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  stopScanning();
                  onClose();
                }}
                aria-label="Close scanner"
              >
                <X className="size-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 lg:p-5">
          <div
            className={cn(
              "grid w-full gap-4 lg:h-full lg:min-h-0 lg:gap-5",
              mode === "page"
                ? "grid-cols-1 lg:grid-cols-[minmax(360px,430px)_minmax(0,1fr)] xl:grid-cols-[minmax(390px,460px)_minmax(0,1fr)]"
                : "grid-cols-1 lg:grid-cols-2",
            )}
          >
            {/* Left Column (Scanner & Manual Check-In) */}
            <div className="flex flex-col min-h-0">
              <div className="flex flex-1 flex-col gap-4 rounded-xl border border-border bg-muted/20 p-3.5 sm:p-4 lg:p-5">
                {noCameraDetected ? (
                  <>
                    {manualLookupForm}
                    {error && !error.includes("No camera device detected") && (
                      <Notice tone="warning" icon={<AlertCircle />}>
                        {error}
                      </Notice>
                    )}
                    {cameraStatusCard}
                    <div className="mt-auto hidden space-y-2 rounded-xl border border-border/70 bg-card/60 p-3.5 text-xs text-on-surface-variant lg:block">
                      <p className="flex items-center gap-1.5 font-semibold text-on-surface">
                        <Keyboard className="size-3.5 text-primary" />
                        Front-Desk Tips
                      </p>
                      <ul className="space-y-1 text-xs leading-relaxed">
                        <li>• USB barcode readers type directly into the Token ID field above.</li>
                        <li>• Use Phone Number lookup when a customer arrives without their pass.</li>
                        <li>• Enable Continuous Mode at busy entrances to auto-ready the next check-in.</li>
                      </ul>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="relative mx-auto flex aspect-[4/3] max-h-[220px] w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-zinc-950 shadow-inner sm:max-h-[260px] lg:aspect-square lg:max-h-[300px]">
                      <div
                        id="reader"
                        className="absolute inset-0 flex size-full items-center justify-center"
                      />

                      {isInitializing && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/50 text-white">
                          <Loader2 strokeWidth={1.5} className="mb-2 size-7 animate-spin" />
                          <span className="text-xs font-medium">Initializing Camera...</span>
                        </div>
                      )}

                      <div className="pointer-events-none absolute left-6 top-6 z-10 size-6 rounded-tl-lg border-l-2 border-t-2 border-white/80 sm:left-7 sm:top-7 sm:size-7" />
                      <div className="pointer-events-none absolute right-6 top-6 z-10 size-6 rounded-tr-lg border-r-2 border-t-2 border-white/80 sm:right-7 sm:top-7 sm:size-7" />
                      <div className="pointer-events-none absolute bottom-6 left-6 z-10 size-6 rounded-bl-lg border-b-2 border-l-2 border-white/80 sm:bottom-7 sm:left-7 sm:size-7" />
                      <div className="pointer-events-none absolute bottom-6 right-6 z-10 size-6 rounded-br-lg border-b-2 border-r-2 border-white/80 sm:bottom-7 sm:right-7 sm:size-7" />

                      {availableCameras.length > 1 && (
                        <div className="absolute right-3 top-3 z-20">
                          <button
                            type="button"
                            onClick={() => {
                              setUseFrontCamera(!useFrontCamera);
                              stopScanning().then(() => setTimeout(() => startScanning(), 100));
                            }}
                            className="cursor-pointer rounded-lg border border-white/20 bg-black/60 p-2 text-white backdrop-blur-sm transition-colors hover:bg-black/80"
                            title="Switch camera"
                            aria-label="Switch camera"
                          >
                            <RefreshCcw strokeWidth={1.75} className="size-4" />
                          </button>
                        </div>
                      )}

                      {scannerStatus === "scanning" && (
                        <div className="pointer-events-none absolute left-[12.5%] top-1/2 z-10 h-0.5 w-3/4 -translate-y-1/2 bg-primary/80" />
                      )}

                      <div className="absolute bottom-3 z-10 flex w-full items-center justify-between px-3">
                        <span className="rounded-md bg-black/60 px-2 py-1 font-mono text-xs uppercase tracking-wider text-white">
                          {availableCameras.length === 0
                            ? "Manual Mode"
                            : scannerStatus === "scanning"
                              ? "Awaiting QR..."
                              : scannerStatus === "processing"
                                ? "Validating..."
                                : "Stopped"}
                        </span>
                        {availableCameras.length > 0 &&
                          (scannerStatus === "scanning" ? (
                            <button
                              type="button"
                              onClick={stopScanning}
                              aria-label="Stop camera"
                              className="cursor-pointer rounded-lg bg-danger p-1.5 text-white shadow-xs"
                            >
                              <StopCircle className="size-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={startScanning}
                              aria-label="Start camera"
                              className="cursor-pointer rounded-lg bg-primary p-1.5 text-primary-foreground shadow-xs"
                            >
                              <PlayCircle className="size-4" />
                            </button>
                          ))}
                      </div>
                    </div>

                    {error && (
                      <Notice tone="warning" icon={<AlertCircle />}>
                        {error}
                      </Notice>
                    )}

                    {manualLookupForm}
                  </>
                )}
              </div>
            </div>

            {/* Right Column (Verification) */}
            <div className="flex flex-col min-h-0" ref={resultContainerRef}>
              <div className="flex flex-1 flex-col rounded-xl border border-border bg-muted/20 p-4 sm:p-5">
                {!validationResult && scannerStatus !== "processing" && (
                  <div className="flex flex-1 flex-col items-center justify-center space-y-3 py-6 text-center text-on-surface-variant lg:py-10">
                    <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-card">
                      <ScanLine className="size-5 opacity-60" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-on-surface">Awaiting Check-In</h3>
                      <p className="mx-auto max-w-xs text-xs">
                        Scan a customer QR pass or look up a ticket ID or phone number to verify arrival details.
                      </p>
                    </div>
                    <div className="hidden flex-wrap items-center justify-center gap-1.5 pt-1 sm:flex">
                      {["Booking Access", "Stage Checkpoints", "Item Entitlements", "Payment Status"].map(
                        (cap) => (
                          <span
                            key={cap}
                            className="rounded-md border border-border bg-card/70 px-2 py-0.5 text-xs text-on-surface-variant"
                          >
                            {cap}
                          </span>
                        ),
                      )}
                    </div>
                  </div>
                )}

                {scannerStatus === "processing" && (
                  <div className="flex flex-1 flex-col items-center justify-center space-y-3 text-center text-primary">
                    <Loader2 className="size-8 animate-spin" />
                    <h3 className="text-sm font-semibold">Verifying...</h3>
                  </div>
                )}

                {validationResult && (
                  <>
                    <div className="mb-5 flex items-start gap-3.5 border-b border-border pb-5">
                      <div
                        className={cn(
                          "flex size-12 shrink-0 items-center justify-center rounded-full border text-base font-bold",
                          validationResult.valid
                            ? "border-success/30 bg-success-soft text-success"
                            : validationResult.isFuture
                              ? "border-warning/30 bg-warning-soft text-warning"
                              : "border-danger/30 bg-danger-soft text-danger",
                        )}
                      >
                        {validationResult.customerName ? (
                          validationResult.customerName.substring(0, 2).toUpperCase()
                        ) : validationResult.valid ? (
                          <Check className="size-5" />
                        ) : validationResult.isFuture ? (
                          <AlertCircle className="size-5" />
                        ) : (
                          <XCircle className="size-5" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <h3 className="truncate text-lg font-semibold text-on-surface">
                          {validationResult.customerName || "Unknown"}
                        </h3>
                        <p className="flex items-center gap-2 font-mono text-xs tabular-nums text-on-surface-variant">
                          {validationResult.displayId && (
                            <span className="font-semibold text-primary">
                              #{validationResult.displayId}
                            </span>
                          )}
                          <span>{validationResult.phone || validationResult.tokenId}</span>
                        </p>
                        <Badge
                          tone={
                            validationResult.valid
                              ? "success"
                              : validationResult.isFuture
                                ? "warning"
                                : "danger"
                          }
                          size="sm"
                        >
                          {validationResult.valid
                            ? "Access Granted"
                            : validationResult.isFuture
                              ? "Early Arrival (Future Date)"
                              : validationResult.isPast
                                ? "Expired / Past Booking"
                                : "Access Denied"}
                        </Badge>
                      </div>
                    </div>

                    <div className="mb-5 flex-1 space-y-3 text-sm">
                      {!validationResult.valid && validationResult.reason && (
                        <Notice
                          tone={validationResult.isFuture ? "warning" : "danger"}
                          icon={<AlertCircle />}
                          title={validationResult.reason}
                        >
                          {validationResult.isFuture && validationResult.canOverride && (
                            <p className="text-xs">
                              Operator early check-in is permitted if queue capacity allows. Use the button below to check in now.
                            </p>
                          )}
                          {validationResult.isPast && (
                            <p className="text-xs">
                              This ticket was not serviced on its scheduled date. Please direct the customer to the reception or create a new walk-in visit.
                            </p>
                          )}
                        </Notice>
                      )}
                      {validationResult.valid && (
                        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-on-surface-variant">Queue / Service:</span>
                            <span className="text-xs font-semibold text-on-surface">
                              {validationResult.queueName || validationResult.serviceBooked || "General"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-on-surface-variant">Queue Status:</span>
                            <Badge tone="neutral" size="sm" className="font-mono">
                              {validationResult.status}
                            </Badge>
                          </div>
                          {validationResult.isAppointment && (
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-on-surface-variant">Appointment:</span>
                              <span className="font-mono text-xs font-medium tabular-nums text-on-surface">
                                {validationResult.scheduledFor
                                  ? formatBranchTime(validationResult.scheduledFor, branchTimezone)
                                  : "Yes"}
                              </span>
                            </div>
                          )}

                          {/* Order & Item Selections */}
                          {(() => {
                            const items =
                              (validationResult.selectedItems as AnyFixMe[]) ||
                              (validationResult.activeStep?.selectedItems as AnyFixMe[]) ||
                              ((validationResult.metadata as AnyFixMe)?.selectedItems as AnyFixMe[]) ||
                              ((validationResult.metadata as AnyFixMe)?.cart as AnyFixMe[]) ||
                              ((validationResult.metadata as AnyFixMe)?.orderItems as AnyFixMe[]) ||
                              [];
                            if (!items || items.length === 0) return null;
                            return (
                              <div className="mt-2 space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-left">
                                <div className="flex items-center justify-between border-b border-border pb-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                                  <span>Customer Order Items</span>
                                  <Badge tone="info" size="sm" className="font-mono tabular-nums">
                                    {items.reduce((sum: number, it: AnyFixMe) => sum + (Number(it.qty || it.quantity) || 1), 0)} items
                                  </Badge>
                                </div>
                                <div className="divide-y divide-border/70 text-xs">
                                  {items.map((item: AnyFixMe, idx: number) => (
                                    <div key={idx} className="flex items-center justify-between py-1.5">
                                      <span className="flex items-center gap-1.5 truncate pr-2 font-medium text-on-surface">
                                        <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-info">
                                          {item.qty || item.quantity || 1}x
                                        </span>
                                        {item.name || item.title || "Item"}
                                      </span>
                                      <div className="flex shrink-0 items-center gap-2">
                                        {item.price ? (
                                          <span className="font-mono text-xs font-semibold tabular-nums text-on-surface">
                                            {item.currency || "ZAR"}{" "}
                                            {(((Number(item.price) || 0) * (Number(item.qty || item.quantity) || 1)) / 100).toFixed(2)}
                                          </span>
                                        ) : null}
                                        {item.category && (
                                          <Badge tone="neutral" size="sm">
                                            {item.category}
                                          </Badge>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}

                          {/* Payment Status Banner */}
                          {(() => {
                            const isPaid = Boolean(validationResult.paymentSummary?.isPaid);
                            const isPending = Boolean(
                              validationResult.pendingCounterPayment ||
                                validationResult.paymentSummary?.isPendingCounter,
                            );
                            const amount =
                              validationResult.pendingCounterPayment?.amount ||
                              validationResult.paymentSummary?.amount ||
                              0;
                            const currency =
                              validationResult.pendingCounterPayment?.currency ||
                              validationResult.paymentSummary?.currency ||
                              "ZAR";
                            const method =
                              validationResult.pendingCounterPayment?.method ||
                              validationResult.paymentSummary?.method ||
                              "Card";

                            if (isPaid) {
                              return (
                                <div className="mt-2 flex items-center justify-between rounded-lg border border-success/30 bg-success-soft p-3">
                                  <div className="flex items-center gap-2.5">
                                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success/15 text-success">
                                      <CheckCircle2 className="size-4" />
                                    </div>
                                    <div>
                                      <div className="text-xs font-semibold uppercase tracking-wider text-success">
                                        Payment Settled
                                      </div>
                                      <div className="font-mono text-xs font-semibold tabular-nums text-on-surface">
                                        {currency} {(amount / 100).toFixed(2)} ({method})
                                      </div>
                                    </div>
                                  </div>
                                  <Badge tone="success" size="sm">
                                    PAID
                                  </Badge>
                                </div>
                              );
                            }

                            if (isPending) {
                              return (
                                <div className="mt-2 flex items-center justify-between rounded-lg border border-warning/40 bg-warning-soft p-3">
                                  <div className="flex items-center gap-2.5">
                                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
                                      <AlertTriangle className="size-4" />
                                    </div>
                                    <div>
                                      <div className="text-xs font-semibold uppercase tracking-wider text-warning">
                                        Pay at Counter (Pending)
                                      </div>
                                      <div className="font-mono text-xs font-semibold tabular-nums text-on-surface">
                                        Due: {currency} {(amount / 100).toFixed(2)}
                                      </div>
                                    </div>
                                  </div>
                                  <Badge tone="warning" variant="solid" size="sm">
                                    PAY AT COUNTER
                                  </Badge>
                                </div>
                              );
                            }

                            return null;
                          })()}

                          {/* Active Stage Details */}
                          {validationResult.activeStep && (
                            <div className="mt-3 border-t border-border pt-3">
                              <div className="mb-2 flex items-center justify-between">
                                <span className="text-xs font-medium text-on-surface-variant">
                                  Current Physical Stage:
                                </span>
                                <Badge tone="info" size="sm">
                                  {validationResult.activeStep.name}
                                </Badge>
                              </div>
                              {validationResult.activeStep.templateStep?.type === "COLLECTION" && (
                                <div className="mt-2 space-y-3 rounded-lg border border-border bg-muted/30 p-3">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-on-surface">
                                      {validationResult.activeStep.templateStep?.entitlementUnit || "Item"} Fulfillment
                                    </span>
                                    <Badge
                                      tone={
                                        validationResult.activeStep.templateStep?.entitlementFormula === "unlimited" ||
                                        validationResult.activeStep.quantityAllocated === null
                                          ? "info"
                                          : (validationResult.activeStep.quantityRedeemed || 0) > 0
                                            ? "warning"
                                            : "neutral"
                                      }
                                      size="sm"
                                    >
                                      {validationResult.activeStep.templateStep?.entitlementFormula === "unlimited" ||
                                      validationResult.activeStep.quantityAllocated === null
                                        ? "Unlimited Access"
                                        : (validationResult.activeStep.quantityRedeemed || 0) > 0
                                          ? "Partial Pickup"
                                          : "Awaiting Pickup"}
                                    </Badge>
                                  </div>

                                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-card py-2 text-center">
                                    <div>
                                      <div className="text-xs font-medium uppercase tracking-wider text-on-surface-variant">
                                        Entitled
                                      </div>
                                      <div className="font-mono text-base font-semibold tabular-nums text-on-surface">
                                        {validationResult.activeStep.templateStep?.entitlementFormula === "unlimited" ||
                                        validationResult.activeStep.quantityAllocated === null
                                          ? "∞"
                                          : validationResult.activeStep.quantityAllocated ?? 1}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-xs font-medium uppercase tracking-wider text-on-surface-variant">
                                        Given
                                      </div>
                                      <div className="font-mono text-base font-semibold tabular-nums text-primary">
                                        {validationResult.activeStep.quantityRedeemed || 0}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-xs font-medium uppercase tracking-wider text-on-surface-variant">
                                        Remaining
                                      </div>
                                      <div className="font-mono text-base font-semibold tabular-nums text-success">
                                        {validationResult.activeStep.templateStep?.entitlementFormula === "unlimited" ||
                                        validationResult.activeStep.quantityAllocated === null
                                          ? "∞"
                                          : Math.max(
                                              0,
                                              (validationResult.activeStep.quantityAllocated || 1) -
                                                (validationResult.activeStep.quantityRedeemed || 0),
                                            )}
                                      </div>
                                    </div>
                                  </div>

                                  {!(
                                    validationResult.activeStep.templateStep?.entitlementFormula === "unlimited" ||
                                    validationResult.activeStep.quantityAllocated === null
                                  ) &&
                                    (validationResult.activeStep.quantityAllocated || 0) <=
                                      (validationResult.activeStep.quantityRedeemed || 0) && (
                                      <Notice tone="success" icon={<CheckCircle2 />}>
                                        Fully Redeemed / Collected
                                      </Notice>
                                    )}

                                  {(() => {
                                    const items =
                                      (validationResult.activeStep?.selectedItems as AnyFixMe[]) ||
                                      ((validationResult.metadata as AnyFixMe)?.selectedItems as AnyFixMe[]) ||
                                      [];
                                    if (!items || items.length === 0) return null;
                                    return (
                                      <div className="space-y-1.5 rounded-lg border border-border bg-card p-2.5 text-left">
                                        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                                          <span>Menu Pre-Orders</span>
                                          <span className="font-mono tabular-nums">
                                            {items.length} item{items.length > 1 ? "s" : ""}
                                          </span>
                                        </div>
                                        <div className="divide-y divide-border/60 text-xs">
                                          {items.map((item: AnyFixMe, idx: number) => (
                                            <div key={idx} className="flex items-center justify-between py-1">
                                              <span className="truncate pr-2 font-medium text-on-surface">
                                                <span className="font-mono font-semibold text-primary">{item.qty}x</span>{" "}
                                                {item.name}
                                              </span>
                                              {item.category && (
                                                <span className="shrink-0 text-xs text-on-surface-variant">
                                                  {item.category}
                                                </span>
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Completed Stage / Collection Historical Notification */}
                          {(!validationResult.activeStep || validationResult.isCompleted) &&
                            validationResult.lastCompletedStep?.templateStep?.type === "COLLECTION" && (
                              <div className="mt-3 space-y-2 rounded-lg border border-success/30 bg-success-soft p-3.5">
                                <div className="flex items-center gap-2 text-xs font-semibold text-success">
                                  <CheckCircle2 className="size-4 shrink-0" />
                                  <span>
                                    All{" "}
                                    {validationResult.lastCompletedStep.templateStep?.entitlementUnit || "Items"}{" "}
                                    Already Collected
                                  </span>
                                </div>
                                <div className="text-xs text-on-surface">
                                  Full allocation fulfilled:{" "}
                                  <span className="font-semibold tabular-nums">
                                    {validationResult.lastCompletedStep.quantityRedeemed} of{" "}
                                    {validationResult.lastCompletedStep.quantityAllocated}{" "}
                                    {validationResult.lastCompletedStep.templateStep?.entitlementUnit || "items"}
                                  </span>
                                  .
                                </div>
                                {validationResult.lastCompletedStep.lastRedeemedAt && (
                                  <div className="font-mono text-xs tabular-nums text-on-surface-variant">
                                    Collected at:{" "}
                                    {formatBranchTime(
                                      validationResult.lastCompletedStep.lastRedeemedAt,
                                      branchTimezone,
                                      { hour: "2-digit", minute: "2-digit" },
                                    )}
                                  </div>
                                )}
                                <div className="border-t border-success/20 pt-2 text-xs font-medium text-success">
                                  Double-redemption blocked. Do not issue duplicate portions.
                                </div>
                              </div>
                            )}
                        </div>
                      )}
                    </div>

                    <div className="mt-auto flex flex-col gap-2.5 border-t border-border pt-4">
                      {validationResult.valid && validationResult.pendingCounterPayment ? (
                        <div className="flex w-full flex-col gap-2.5">
                          <Notice tone="warning" icon={<AlertTriangle />} title="PAYMENT REQUIRED BEFORE SERVICE">
                            Due:{" "}
                            <strong className="font-mono tabular-nums">
                              {validationResult.pendingCounterPayment.currency || "ZAR"}{" "}
                              {((validationResult.pendingCounterPayment.amount || 0) / 100).toFixed(2)}
                            </strong>{" "}
                            — Record payment in the Service Desk before advancing this ticket.
                          </Notice>
                          <Button
                            type="button"
                            block
                            onClick={() => {
                              stopScanning();
                              onScanSuccess(validationResult);
                            }}
                          >
                            <CreditCard className="size-4" />
                            Go to Service Desk — Record Payment
                            <ArrowRight className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            block
                            onClick={() => {
                              setValidationResult(null);
                              startScanning();
                            }}
                          >
                            Scan Another Ticket
                          </Button>
                        </div>
                      ) : validationResult.valid ? (
                        validationResult.activeStep ? (
                          <div className="flex w-full flex-col gap-2">
                            {validationResult.activeStep.templateStep?.type === "CHECKPOINT" ? (
                              <Button type="button" variant="success" block onClick={handleAdvanceStep}>
                                <CheckCircle2 className="size-4" />
                                Check In / Clear Attendance
                              </Button>
                            ) : validationResult.activeStep.templateStep?.type === "COLLECTION" &&
                              (validationResult.activeStep.templateStep?.entitlementFormula === "unlimited" ||
                                validationResult.activeStep.quantityAllocated === null) ? (
                              <Button type="button" block onClick={() => handleRedeem(1)}>
                                <CheckCircle2 className="size-4" />
                                Redeem / Log 1 {validationResult.activeStep.templateStep?.entitlementUnit || "Pass"}
                              </Button>
                            ) : validationResult.activeStep.templateStep?.type === "COLLECTION" &&
                              (validationResult.activeStep.quantityAllocated || 0) >
                                (validationResult.activeStep.quantityRedeemed || 0) ? (
                              <div className="flex w-full flex-col gap-2">
                                <Button
                                  type="button"
                                  block
                                  onClick={() =>
                                    handleRedeem(
                                      (validationResult.activeStep.quantityAllocated || 0) -
                                        (validationResult.activeStep.quantityRedeemed || 0),
                                    )
                                  }
                                >
                                  <CheckCircle2 className="size-4" /> Give All Remaining (
                                  {(validationResult.activeStep.quantityAllocated || 0) -
                                    (validationResult.activeStep.quantityRedeemed || 0)}{" "}
                                  {validationResult.activeStep.templateStep?.entitlementUnit || "plates"})
                                </Button>
                                {(validationResult.activeStep.quantityAllocated || 0) -
                                  (validationResult.activeStep.quantityRedeemed || 0) >
                                  1 && (
                                  <Button type="button" variant="outline" size="sm" block onClick={() => handleRedeem(1)}>
                                    Give 1 {validationResult.activeStep.templateStep?.entitlementUnit || "plate"} Only
                                  </Button>
                                )}
                              </div>
                            ) : (
                              <Button
                                type="button"
                                block
                                onClick={() => {
                                  stopScanning();
                                  onScanSuccess(validationResult);
                                }}
                              >
                                Open Record
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              block
                              onClick={() => setShowSkipConfirm(true)}
                            >
                              Skip Step
                            </Button>
                          </div>
                        ) : validationResult.isAppointment && !validationResult.checkedIn ? (
                          <Button type="button" variant="success" block onClick={handleCheckIn}>
                            <CheckCircle2 className="size-4" /> Check In
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            block
                            onClick={() => {
                              stopScanning();
                              onScanSuccess(validationResult);
                            }}
                          >
                            View Full Record
                          </Button>
                        )
                      ) : null}
                      {!validationResult.valid && validationResult.isFuture && validationResult.canOverride && (
                        <Button
                          type="button"
                          onClick={handleEarlyCheckInOverride}
                          disabled={manualProcessing}
                          loading={manualProcessing}
                          block
                        >
                          <CheckCircle2 className="size-4" />
                          Override &amp; Check In Early
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        block
                        onClick={() => {
                          setValidationResult(null);
                          startScanning();
                        }}
                      >
                        <RefreshCcw className="size-4" /> Scan Next
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <Dialog
        flush
        size="sm"
        open={!!outcomePrompt}
        onOpenChange={(open) => {
          if (!open) setOutcomePrompt(null);
        }}
      >
        <DialogHeader onClose={() => setOutcomePrompt(null)}>
          <DialogTitle>Select Outcome</DialogTitle>
          <DialogDescription>Choose the result of this checkpoint to advance the visit.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-2">
          {validationResult?.activeStep?.templateStep?.outcomeOptions?.map((opt: string) => (
            <Button
              key={opt}
              type="button"
              variant="outline"
              block
              onClick={() => executeAdvanceStep(opt)}
            >
              {opt}
            </Button>
          ))}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={() => setOutcomePrompt(null)}>
            Cancel
          </Button>
        </DialogFooter>
      </Dialog>

      <ConfirmModal
        isOpen={showSkipConfirm}
        onClose={() => setShowSkipConfirm(false)}
        onConfirm={handleSkipStep}
        title="Skip Journey Step"
        description="Are you sure you want to skip this journey step? The step will be marked as skipped and the customer will advance to the next step."
        confirmText="Skip Step"
        variant="warning"
        isLoading={isSkipping}
      />
    </>
  );

  return mode === "modal" ? (
    <Dialog
      flush
      size="2xl"
      open
      onOpenChange={(open) => {
        if (!open) {
          stopScanning();
          onClose?.();
        }
      }}
    >
      {innerContent}
    </Dialog>
  ) : (
    innerContent
  );
}
