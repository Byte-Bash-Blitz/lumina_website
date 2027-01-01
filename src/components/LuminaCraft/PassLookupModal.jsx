import React, { useState } from 'react'
import { CLAN_LIST, getClanTheme } from './showcaseConfig'
import { lookupShowcasePass } from './showcaseService'

const PassLookupModal = ({ onClose, onFoundPass }) => {
  const [name, setName] = useState('')
  const [clan, setClan] = useState('')
  const [passId, setPassId] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }

  const handleSearch = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const pass = await lookupShowcasePass({ name, clan, passId })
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
            <h2 className="text-sm sm:text-base mt-1">Find My Pass</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 bg-[#2b203d] border border-white/30 text-[9px]"
          >
            X
          </button>
        </div>

        <label className="block">
          <span className="block text-[8px] uppercase text-[#ffdce8] mb-1.5">Name *</span>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your registered name"
            style={mono}
            className="w-full px-3 py-2.5 bg-[#0e0a16] border-2 border-[#5c436e] text-white text-base sm:text-sm font-bold focus:outline-none focus:border-[#f5a9c4]"
          />
        </label>

        <div>
          <span className="block text-[8px] uppercase text-[#ffdce8] mb-1.5">Clan Name</span>
          <div className="grid grid-cols-2 gap-1.5">
            {CLAN_LIST.map((c) => {
              const theme = getClanTheme(c)
              const active = clan === c
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setClan(active ? '' : c)}
                  className="py-2 px-2 border-2 text-[8px] uppercase font-bold truncate"
                  style={
                    active
                      ? { backgroundColor: theme.bgTop, borderColor: theme.border, color: '#fff' }
                      : { backgroundColor: '#0e0a16', borderColor: '#5c436e', color: '#e5dce8' }
                  }
                >
                  {c === 'Shadastria Adepti' ? 'Shadastria' : c}
                </button>
              )
            })}
          </div>
        </div>

        <label className="block">
          <span className="block text-[8px] uppercase text-[#ffdce8] mb-1.5">Pass ID (Optional)</span>
          <input
            type="text"
            value={passId}
            onChange={(e) => setPassId(e.target.value.toUpperCase())}
            placeholder="e.g. LUM-2027-0001"
            style={mono}
            className="w-full px-3 py-2.5 bg-[#0e0a16] border-2 border-[#5c436e] text-white text-base sm:text-sm font-bold uppercase placeholder:normal-case focus:outline-none focus:border-[#f5a9c4]"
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
          {loading ? 'Searching...' : 'Open My Pass'}
        </button>
      </form>
    </div>
  )
}

export default PassLookupModal
