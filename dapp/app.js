(() => {
    const ABI = [
        "function name() view returns (string)",
        "function symbol() view returns (string)",
        "function balanceOf(address) view returns (uint256)",
        "function currentPeriod() view returns (uint256)",
        "function rewardBpsForPeriod(uint256) view returns (uint16)",
        "function claimableReward(address) view returns (uint256)",
        "function claimRewards()",
    ];
    const cfg = window.AEGIS_CONFIG || {};
    const $ = (id) => document.getElementById(id);
    const status = (t) => { $("status").textContent = t; };
    let token, account, symbol = "";

    const fmt = (v) => Number(ethers.formatUnits(v, 18)).toLocaleString(undefined, { maximumFractionDigits: 4 });

    async function refresh() {
        const [bal, period] = await Promise.all([token.balanceOf(account), token.currentPeriod()]);
        const [bps, claimable] = await Promise.all([token.rewardBpsForPeriod(period), token.claimableReward(account)]);
        $("balance").textContent = `${fmt(bal)} ${symbol}`;
        $("period").textContent = period.toString();
        $("rate").textContent = `${(Number(bps) / 100).toFixed(2)}%`;
        $("claimable").textContent = `${fmt(claimable)} ${symbol}`;
        $("claim").disabled = claimable === 0n;
    }

    $("connect").onclick = async () => {
        try {
            if (!window.ethereum) return status("No wallet found. Install a browser wallet such as MetaMask.");
            if (!/^0x[0-9a-fA-F]{40}$/.test(cfg.tokenAddress || "")) return status("Set tokenAddress in config.js first.");
            const provider = new ethers.BrowserProvider(window.ethereum);
            await provider.send("eth_requestAccounts", []);
            const { chainId } = await provider.getNetwork();
            if (Number(chainId) !== Number(cfg.chainId)) return status(`Switch your wallet to chain ${cfg.chainId}.`);
            const signer = await provider.getSigner();
            account = await signer.getAddress();
            token = new ethers.Contract(cfg.tokenAddress, ABI, signer);
            symbol = await token.symbol();
            $("title").textContent = `${await token.name()} — Claim`;
            $("info").hidden = false;
            status(`Connected: ${account.slice(0, 6)}…${account.slice(-4)}`);
            await refresh();
        } catch (e) { status(e.shortMessage || e.message); }
    };

    $("claim").onclick = async () => {
        try {
            $("claim").disabled = true;
            const tx = await token.claimRewards();
            $("tx").textContent = "Waiting for confirmation…";
            await tx.wait();
            $("tx").innerHTML = "";
            const a = document.createElement("a");
            a.href = `${cfg.explorer}/tx/${tx.hash}`; a.textContent = "Claimed — view transaction"; a.target = "_blank"; a.rel = "noopener";
            $("tx").appendChild(a);
            await refresh();
        } catch (e) { $("tx").textContent = e.shortMessage || e.message; await refresh(); }
    };
})();
