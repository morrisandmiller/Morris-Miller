import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLiveStats } from "../context/LiveStatsContext";
import { useProducts } from "../context/ProductsContext";
import { useSettings } from "../context/SettingsContext";
import { useStore } from "../context/StoreContext";
import {
  cancelOrderByCustomer,
  completeRazorpayPaymentForOrder,
  createOrder,
  deleteMyAddressRequest,
  getRazorpayConfig,
  getUserById,
  normalizeMobileDigits,
  updateMyAddressRequest,
  validateCouponCode
} from "../lib/db";
import { RazorpayDismissedError } from "../lib/razorpay";
import { formatINR, computeOrderShipping } from "../lib/format";
import type { Address, Coupon, Order } from "../types";

export function CheckoutPage() {
  const { user } = useAuth();
  const { settings } = useSettings();
  const { refreshLiveStats } = useLiveStats();
  const { publishedProducts, refreshProducts } = useProducts();
  const { bag, subtotal, clearBag } = useStore();
  const navigate = useNavigate();

  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("new");
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [savingAddressEdit, setSavingAddressEdit] = useState(false);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);

  // New address form fields
  const [fullName, setFullName] = useState(user?.name || "");
  const [mobile, setMobile] = useState(user?.mobile || "");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [addrSubmitted, setAddrSubmitted] = useState(false);

  // Payment
  const [paymentMethod, setPaymentMethod] =
    useState<Order["paymentMethod"]>("UPI");
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);

  // Coupon
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    coupon: Coupon;
    discount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  const fullNameRef = useRef<HTMLInputElement>(null);
  const mobileRef = useRef<HTMLInputElement>(null);
  const line1Ref = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef<HTMLInputElement>(null);
  const pincodeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Checkout — MORRIS MILLER";
    let active = true;
    getRazorpayConfig()
      .then((cfg) => {
        if (active) setRazorpayEnabled(cfg.enabled);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) return;
    getUserById(user.id).then((record) => {
      if (!active) return;
      const addrs = record?.addresses || [];
      setSavedAddresses(addrs);
      if (addrs.length > 0) {
        const def = addrs.find((a) => a.isDefault) || addrs[0];
        setSelectedAddressId(def.id);
      } else {
        setSelectedAddressId("new");
      }
      if (record) {
        setFullName(record.name);
        setMobile(record.mobile);
      }
      setLoadingProfile(false);
    });
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  if (bag.length === 0) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-newsprint border border-ruleLine rounded p-8 text-center space-y-4">
          <h1 className="font-serif text-3xl text-ink">Your cart is empty</h1>
          <p className="text-xs text-inkMuted">
            Add an in-stock cargo or utility trouser before checking out.
          </p>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-6 py-3 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-wider font-medium"
          >
            Browse Collection
          </Link>
        </div>
      </section>
    );
  }

  const discount = appliedCoupon ? appliedCoupon.discount : 0;
  const { shipping } = computeOrderShipping(
    bag,
    publishedProducts,
    subtotal,
    settings.freeShippingThreshold,
    settings.shippingFee
  );
  const total = Math.max(0, subtotal - discount + shipping);

  const isNewAddress = selectedAddressId === "new";
  const isAddressFormVisible = isNewAddress || editingAddressId !== null;

  const getAddressErrors = () => {
    if (!isAddressFormVisible) return {};
    return {
      fullName: !fullName.trim() ? "Full name is required." : null,
      mobile:
        normalizeMobileDigits(mobile) === null
          ? "Enter a valid 10-digit Indian mobile number."
          : null,
      line1: !line1.trim() ? "Street address is required." : null,
      city: !city.trim() ? "City is required." : null,
      stateName: !stateName.trim() ? "State is required." : null,
      pincode: !/^\d{6}$/.test(pincode.trim())
        ? "Enter a valid 6-digit pincode."
        : null
    };
  };

  const addrErrors = addrSubmitted ? getAddressErrors() : {};

  const populateAddressForm = (addr: Address) => {
    setFullName(addr.fullName);
    setMobile(addr.mobile);
    setLine1(addr.line1);
    setLine2(addr.line2 || "");
    setCity(addr.city);
    setStateName(addr.state);
    setPincode(addr.pincode);
  };

  const handleEditAddress = (addr: Address) => {
    setSelectedAddressId(addr.id);
    setEditingAddressId(addr.id);
    setAddrSubmitted(false);
    setSubmitError(null);
    populateAddressForm(addr);
  };

  const handleCancelAddressEdit = () => {
    setEditingAddressId(null);
    setAddrSubmitted(false);
  };

  const handleSaveAddressEdit = async () => {
    if (!editingAddressId) return;
    setAddrSubmitted(true);
    setSubmitError(null);
    const errs = getAddressErrors();
    if (Object.values(errs).some(Boolean)) {
      return;
    }

    setSavingAddressEdit(true);
    try {
      const normMobile = normalizeMobileDigits(mobile)!;
      const updated = await updateMyAddressRequest(editingAddressId, {
        fullName: fullName.trim(),
        mobile: normMobile,
        line1: line1.trim(),
        line2: line2.trim() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim()
      });
      const record = await getUserById(user.id);
      setSavedAddresses(record?.addresses || []);
      setEditingAddressId(null);
      setSelectedAddressId(updated.id);
      setAddrSubmitted(false);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not update the address."
      );
    } finally {
      setSavingAddressEdit(false);
    }
  };

  const handleDeleteAddress = async (addr: Address) => {
    if (!window.confirm(`Remove ${addr.fullName}'s address?`)) return;

    setDeletingAddressId(addr.id);
    setSubmitError(null);
    try {
      await deleteMyAddressRequest(addr.id);
      const record = await getUserById(user.id);
      const remainingAddresses = record?.addresses || [];
      setSavedAddresses(remainingAddresses);

      if (editingAddressId === addr.id) {
        setEditingAddressId(null);
        setAddrSubmitted(false);
      }

      if (selectedAddressId === addr.id) {
        const nextAddress =
          remainingAddresses.find((item) => item.isDefault) || remainingAddresses[0];
        setSelectedAddressId(nextAddress?.id || "new");
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not remove the address."
      );
    } finally {
      setDeletingAddressId(null);
    }
  };

  const handleApplyCoupon = async () => {
    setCouponError(null);
    setApplyingCoupon(true);
    try {
      const res = await validateCouponCode(couponInput, subtotal);
      if (!res.valid) {
        setAppliedCoupon(null);
        setCouponError(res.reason);
      } else {
        setAppliedCoupon({ coupon: res.coupon, discount: res.discount });
      }
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handlePlaceOrder = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);
    setAddrSubmitted(true);

    let chosenAddress: Address | undefined;
    if (isNewAddress) {
      const errs = getAddressErrors();
      if (errs.fullName) {
        fullNameRef.current?.focus();
        return;
      }
      if (errs.mobile) {
        mobileRef.current?.focus();
        return;
      }
      if (errs.line1) {
        line1Ref.current?.focus();
        return;
      }
      if (errs.city) {
        cityRef.current?.focus();
        return;
      }
      if (errs.stateName) {
        stateRef.current?.focus();
        return;
      }
      if (errs.pincode) {
        pincodeRef.current?.focus();
        return;
      }
      const normMobile = normalizeMobileDigits(mobile)!;
      chosenAddress = {
        id: `addr-${Date.now()}`,
        fullName: fullName.trim(),
        mobile: normMobile,
        line1: line1.trim(),
        line2: line2.trim() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        isDefault: savedAddresses.length === 0
      };
    } else if (editingAddressId) {
      const errs = getAddressErrors();
      if (Object.values(errs).some(Boolean)) {
        if (errs.fullName) fullNameRef.current?.focus();
        else if (errs.mobile) mobileRef.current?.focus();
        else if (errs.line1) line1Ref.current?.focus();
        else if (errs.city) cityRef.current?.focus();
        else if (errs.stateName) stateRef.current?.focus();
        else if (errs.pincode) pincodeRef.current?.focus();
        return;
      }
      try {
        chosenAddress = await updateMyAddressRequest(editingAddressId, {
          fullName: fullName.trim(),
          mobile: normalizeMobileDigits(mobile)!,
          line1: line1.trim(),
          line2: line2.trim() || undefined,
          city: city.trim(),
          state: stateName.trim(),
          pincode: pincode.trim()
        });
        setEditingAddressId(null);
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : "Could not update the address."
        );
        return;
      }
    } else {
      chosenAddress = savedAddresses.find((a) => a.id === selectedAddressId);
      if (!chosenAddress) {
        setSubmitError("Please select a delivery address.");
        return;
      }
    }

    setPlacing(true);
    try {
      const order = await createOrder({
        userId: user.id,
        customerName: user.name,
        customerEmail: user.email,
        customerMobile: user.mobile || chosenAddress.mobile,
        items: bag.map((item) => ({
          productId: item.id,
          title: item.title,
          image: item.image,
          size: item.size,
          qty: item.qty,
          price: item.price
        })),
        address: chosenAddress,
        paymentMethod,
        couponCode: appliedCoupon?.coupon.code,
        saveAddress: isNewAddress
      });

      if (paymentMethod !== "COD") {
        try {
          await completeRazorpayPaymentForOrder({
            order,
            storeName: settings.storeName,
            preferredMethod: paymentMethod === "UPI" ? "upi" : "card"
          });
        } catch (payErr) {
          await cancelOrderByCustomer(
            order.id,
            user.id,
            payErr instanceof RazorpayDismissedError
              ? "Online payment cancelled at checkout"
              : "Online payment failed at checkout"
          ).catch(() => undefined);
          await refreshProducts().catch(() => undefined);
          throw payErr;
        }
      }

      clearBag();
      await Promise.all([refreshProducts(), refreshLiveStats()]);
      navigate(`/order-success/${order.id}`, { replace: true });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not place your order."
      );
    } finally {
      setPlacing(false);
    }
  };

  return (
    <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      <div className="pb-6 border-b border-ruleLine mb-8">
        <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold">
          DISPATCH CHECKOUT
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl text-ink mt-1">
          Complete Your Order
        </h1>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mb-6 text-xs text-[#8A3912] bg-[#F7EAD9] border border-[#DFC09C] p-3.5 rounded"
        >
          {submitError}
        </div>
      )}

      <form
        onSubmit={handlePlaceOrder}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        {/* Left Column: Address, Payment, Coupon */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Delivery Address */}
          <div className="bg-newsprint border border-ruleLine rounded p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-ruleLine pb-3">
              <h2 className="font-serif text-2xl text-ink">Delivery Address</h2>
              {savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAddressId(null);
                    setSelectedAddressId(isNewAddress ? savedAddresses[0].id : "new");
                  }}
                  className="text-xs text-rust underline underline-offset-4 cursor-pointer"
                >
                  {isNewAddress ? "Use Saved Address" : "+ Add New Address"}
                </button>
              )}
            </div>

            {!loadingProfile && savedAddresses.length > 0 && (
              <div className="space-y-2.5">
                {savedAddresses.map((addr) => (
                  <div
                    key={addr.id}
                    className={`flex items-start gap-3 p-3.5 rounded border transition-colors ${
                      selectedAddressId === addr.id
                        ? "border-ink bg-newsprintWarm/70"
                        : "border-ruleLine hover:border-ink/50"
                    }`}
                  >
                    <label className="flex flex-1 items-start gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="savedAddress"
                        checked={selectedAddressId === addr.id}
                        onChange={() => {
                          setEditingAddressId(null);
                          setSelectedAddressId(addr.id);
                        }}
                        className="mt-0.5 accent-[#B54A1C]"
                      />
                      <div className="text-xs space-y-0.5">
                        <p className="font-semibold text-ink">
                          {addr.fullName}{" "}
                          <span className="font-normal text-inkMuted">
                            &bull; +91 {addr.mobile}
                          </span>
                        </p>
                        <p className="text-inkMuted">
                          {addr.line1}
                          {addr.line2 ? `, ${addr.line2}` : ""}
                        </p>
                        <p className="text-inkMuted">
                          {addr.city}, {addr.state} &ndash; {addr.pincode}
                        </p>
                      </div>
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleEditAddress(addr)}
                        className="text-xs text-rust underline underline-offset-4 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(addr)}
                        disabled={deletingAddressId === addr.id}
                        className="text-xs text-[#8A3912] underline underline-offset-4 disabled:opacity-60 cursor-pointer"
                      >
                        {deletingAddressId === addr.id ? "Removing..." : "Delete"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isAddressFormVisible && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label htmlFor="chk-fullname" className="block text-xs font-medium text-ink mb-1.5">
                    Full name
                  </label>
                  <input
                    ref={fullNameRef}
                    id="chk-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
                  />
                  {addrErrors.fullName && (
                    <p className="mt-1 text-xs text-[#8A3912]">{addrErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-mobile" className="block text-xs font-medium text-ink mb-1.5">
                    Mobile number (+91)
                  </label>
                  <input
                    ref={mobileRef}
                    id="chk-mobile"
                    type="tel"
                    inputMode="numeric"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
                  />
                  {addrErrors.mobile && (
                    <p className="mt-1 text-xs text-[#8A3912]">{addrErrors.mobile}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="chk-line1" className="block text-xs font-medium text-ink mb-1.5">
                    Address line 1
                  </label>
                  <input
                    ref={line1Ref}
                    id="chk-line1"
                    type="text"
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    placeholder="Flat / House No., Building, Street"
                    className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
                  />
                  {addrErrors.line1 && (
                    <p className="mt-1 text-xs text-[#8A3912]">{addrErrors.line1}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="chk-line2" className="block text-xs font-medium text-ink mb-1.5">
                    Address line 2 (Optional)
                  </label>
                  <input
                    id="chk-line2"
                    type="text"
                    value={line2}
                    onChange={(e) => setLine2(e.target.value)}
                    placeholder="Area / Landmark"
                    className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <div>
                  <label htmlFor="chk-city" className="block text-xs font-medium text-ink mb-1.5">
                    City
                  </label>
                  <input
                    ref={cityRef}
                    id="chk-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
                  />
                  {addrErrors.city && (
                    <p className="mt-1 text-xs text-[#8A3912]">{addrErrors.city}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-state" className="block text-xs font-medium text-ink mb-1.5">
                    State
                  </label>
                  <input
                    ref={stateRef}
                    id="chk-state"
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
                  />
                  {addrErrors.stateName && (
                    <p className="mt-1 text-xs text-[#8A3912]">{addrErrors.stateName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-pincode" className="block text-xs font-medium text-ink mb-1.5">
                    6-digit Pincode
                  </label>
                  <input
                    ref={pincodeRef}
                    id="chk-pincode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                    placeholder="400050"
                    className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
                  />
                  {addrErrors.pincode && (
                    <p className="mt-1 text-xs text-[#8A3912]">{addrErrors.pincode}</p>
                  )}
                </div>
                {editingAddressId && (
                  <div className="sm:col-span-2 flex items-center justify-end gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleCancelAddressEdit}
                      className="px-4 py-2 rounded border border-ruleLine text-xs text-ink hover:border-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAddressEdit}
                      disabled={savingAddressEdit}
                      className="px-4 py-2 rounded bg-ink text-newsprint text-xs font-medium disabled:opacity-60 cursor-pointer"
                    >
                      {savingAddressEdit ? "Saving..." : "Save Address"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Payment Method */}
          <div className="bg-newsprint border border-ruleLine rounded p-6 space-y-4">
            <h2 className="font-serif text-2xl text-ink border-b border-ruleLine pb-3">
              Payment Method
            </h2>
            <div className="space-y-2.5 text-xs">
              <label className="flex items-center gap-3 p-3 rounded border border-ruleLine cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "UPI"}
                  onChange={() => setPaymentMethod("UPI")}
                  className="accent-[#B54A1C]"
                />
                <span className="font-medium text-ink">
                  {razorpayEnabled
                    ? "UPI (Google Pay, PhonePe, Paytm via Razorpay)"
                    : "UPI (Test Mode)"}
                </span>
              </label>

              <label className="flex items-center gap-3 p-3 rounded border border-ruleLine cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "CARD"}
                  onChange={() => setPaymentMethod("CARD")}
                  className="accent-[#B54A1C]"
                />
                <span className="font-medium text-ink">
                  {razorpayEnabled
                    ? "Credit / Debit Card / Netbanking (via Razorpay)"
                    : "Credit / Debit Card (Test Mode)"}
                </span>
              </label>

              <label className="flex items-center gap-3 p-3 rounded border border-ruleLine cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "COD"}
                  onChange={() => setPaymentMethod("COD")}
                  className="accent-[#B54A1C]"
                />
                <span className="font-medium text-ink">Cash on Delivery (COD)</span>
              </label>
            </div>
          </div>

          {/* 3. Promo Coupon */}
          <div className="bg-newsprint border border-ruleLine rounded p-6 space-y-3">
            <h2 className="font-serif text-xl text-ink">Promo Code</h2>
            {appliedCoupon ? (
              <div className="flex items-center justify-between p-3 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <span>
                  Coupon <strong>{appliedCoupon.coupon.code}</strong> applied (&minus;
                  {formatINR(appliedCoupon.discount)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput("");
                  }}
                  className="underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="chk-coupon"
                  type="text"
                  aria-label="Coupon code"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. WELCOME10)"
                  className="flex-1 px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
                />
                <button
                  type="button"
                  disabled={applyingCoupon}
                  onClick={handleApplyCoupon}
                  className="min-h-[40px] px-5 py-2.5 rounded border border-ink text-xs font-medium text-ink hover:bg-ink hover:text-newsprint transition-colors cursor-pointer disabled:opacity-50"
                >
                  {applyingCoupon ? "Checking..." : "Apply"}
                </button>
              </div>
            )}
            {couponError && <p className="text-xs text-[#8A3912]">{couponError}</p>}
          </div>
        </div>

        {/* Right Column: Order Summary */}
        <aside className="lg:col-span-5 bg-newsprintWarm border border-ruleLine rounded p-6 space-y-5">
          <h2 className="font-serif text-2xl text-ink border-b border-ruleLine pb-3">
            Order Summary
          </h2>

          <div className="divide-y divide-ruleLine">
            {bag.map((entry) => (
              <div key={`${entry.id}:${entry.size}`} className="py-3 flex items-center gap-3">
                <img
                  src={entry.image}
                  alt={entry.title}
                  className="w-12 h-16 object-cover rounded border border-ruleLine bg-newsprint shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-serif text-base text-ink truncate">{entry.title}</p>
                  <p className="text-[11px] text-inkMuted">
                    Waist {entry.size}" &times; {entry.qty}
                  </p>
                </div>
                <span className="text-xs font-semibold text-ink">
                  {formatINR(entry.price * entry.qty)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-ruleLine space-y-2 text-xs">
            <div className="flex justify-between text-inkMuted">
              <span>Subtotal</span>
              <span className="text-ink font-medium">{formatINR(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-800">
                <span>Coupon Discount</span>
                <span>&minus;{formatINR(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-inkMuted">
              <span>Shipping</span>
              <span className="text-ink font-medium">
                {shipping === 0 ? "Free" : formatINR(shipping)}
              </span>
            </div>
            <div className="pt-3 border-t border-ruleLine flex justify-between items-baseline">
              <span className="text-xs uppercase tracking-wider font-semibold text-ink">
                Total
              </span>
              <span className="font-serif text-2xl text-ink">{formatINR(total)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={placing}
            className="w-full py-3.5 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-[0.15em] font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            {placing
              ? paymentMethod !== "COD" && razorpayEnabled
                ? "Opening Razorpay..."
                : "Placing Order..."
              : paymentMethod !== "COD" && razorpayEnabled
                ? `Pay ${formatINR(total)} with Razorpay`
                : "Place Order"}
          </button>
        </aside>
      </form>
    </section>
  );
}
