import React, { useState } from 'react'
import { lookupShowcasePass } from './showcaseService'

const PassLookupModal = ({ onClose, onFoundPass }) => {
  const [regNo, setRegNo] = useState('')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }

  const handleSearch = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const pass = await lookupShowcasePass(regNo, email)
      onFoundPass?.(pass)
    } catch (err) {
      setError(err?.message || 'Pass not found.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#100a18]/75 backdrop-blur-sm">
      <form
        onSubmit={handleSearch}
        className="w-full max-w-md bg-[#181224] border-4 border-[#f5a9c4] p-5 sm:p-6 shadow-[8px_8px_0_rgba(0,0,0,0.75)] text-white space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[9px] uppercase tracking-[0.2em] text-[#f5a9c4]">Pass Vault</p>
            <h2 className="text-sm sm:text-base mt-1">Retrieve My Pass</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 bg-[#2b203d] border border-white/30 text-[9px]"
          >
            X
          </button>
        </div>

        <p className="text-xs text-[#e5dce8] leading-relaxed" style={mono}>
          Verify both your Register Number and registered Email to unlock your pass.
        </p>

        <label className="block">
          <span className="block text-[8px] uppercase text-[#ffdce8] mb-1.5">Register No.</span>
          <input
            type="text"
            required
            value={regNo}
            onChange={(e) => setRegNo(e.target.value.toUpperCase())}
            placeholder="e.g. 24RUCS018"
            style={mono}
            className="w-full px-3 py-2.5 bg-[#0e0a16] border-2 border-[#5c436e] text-white text-base sm:text-sm font-bold uppercase placeholder:normal-case focus:outline-none focus:border-[#f5a9c4]"
          />
        </label>

        <label className="block">
          <span className="block text-[8px] uppercase text-[#ffdce8] mb-1.5">Email Address</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            style={mono}
            className="w-full px-3 py-2.5 bg-[#0e0a16] border-2 border-[#5c436e] text-white text-base sm:text-sm font-bold focus:outline-none focus:border-[#f5a9c4]"
          />
        </label>

        {error && (
          <p className="text-xs font-bold text-[#fca5a5] bg-[#2e1015] border border-[#ef4444]/60 px-3 py-2" style={mono}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-[#f7c0d3] hover:bg-[#ffd4e3] text-[#281122] text-[9px] uppercase border-3 border-[#6e2a46] shadow-[3px_3px_0_#000]"
        >
          {loading ? 'Verifying...' : 'Open My Pass'}
        </button>
      </form>
    </div>
  )
}

export default PassLookupModal
