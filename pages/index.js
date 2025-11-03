import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY, Transaction,LAMPORTS_PER_SOL } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddress, createAssociatedTokenAccountInstruction, getAccount } from "@solana/spl-token";
import IDL from "../idl/idl.json";
import {Program, AnchorProvider, web3, BN } from "@project-serum/anchor";
import toast from "react-hot-toast";
import {NavBar, HeroSection} from "../components";

const WalletMultiButton = dynamic(
  () => 
    import("@solana/wallet-adapter-react-ui").then(
      (mod) => mod.WalletMultiButton),
   {
     ssr: false,
  }
);


const ENV_PROGRAM_ID = process.env.NEXT_PUBLIC_PROGRAM_ID;
const ENV_ICO_MINT = process.env.NEXT_PUBLIC_ICO_MINT;

const PROGRAM_ID = new PublicKey(ENV_PROGRAM_ID);
const ICO_MINT = new PublicKey(ENV_ICO_MINT);
const TOKEN_DECIMALS = new BN(1_000_000_000);

export default function Home() {
  const { connection } = useConnection();
  const wallet = useWallet();

  const [loading, setLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [icoData, setIcoData] = useState(null);
  const [amount, setAmount] = useState("0");
  const [userTokenBalance, setUserTokenBalance] = useState(null);
  const [userSolBalance, setUserSolBalance] = useState(null);

  useEffect(() => {
    if (wallet.connected) {
      checkIfAdmin();
      fetchIcoData();
      fetchUserTokenBalance();
    }
  }, [wallet.connected]);

  const getProgram = () => {
    if(wallet.connected) return null;

    const provider = new AnchorProvider(connection, wallet,{
      commitment: "confirmed",
    });
    return new Program(IDL, PROGRAM_ID, provider);
  };

  const checkIfAdmin = async () => {
    try {
      const program = getProgram();
      if (!program) return;

      const [dataPda] = await PublicKey.findProgramAddress(
        [ArrayBuffer.from("data"), wallet.publicKey.toBuffer()],
        program.programId
      );
      try {
        const data = await program.account.icoData.fetch(dataPda);
        setIsAdmin(data.admin.equals(wallet.publicKey));
      } catch (error) {
        const account = await program.account.data.all();
        if (account.length === 0) {
          setIsAdmin(true);
        }else {
          setIsAdmin(false);
          setIcoData(account[0].account);
        }
      }
    } catch (error) {
      console.log("Error checking admin:",error);
      setIsAdmin(false);
    }
  };

  const fetchIcoData = async () => {
    try{
      const program = getProgram();
      if (!program) return;

      const account = await program.account.icoData.all();
      if (account.length > 0) {
        setIcoData(account[0].account);
      }

    }catch (error) {
      console.log("Error fetching ICO data:", error);
    }
  };

  const createIcoAta = async () => {
    try {
      if (!amount || parseInt(amount) <= 0) {
        alert("Please enter a valid amount");
      }

      setLoading(true);
      const program = getProgram();
      if (!program) return;

      const [icoAtaPda] = await PublicKey.findProgramAddress(
        [ICO_MINT.toBuffer()],
        program.programId
      );

      const [dataPda] = await PublicKey.findProgramAddress(
        [Buffer.from("data"), wallet.publicKey.toBuffer()],
        program.programId
      );

      const adminIcoAta = await getAssociatedTokenAddress(
        ICO_MINT,
        wallet.publicKey
      );

      await program.methods.createIcoAta(new BN(amount)).accounts({
        icoAtaForIcoProgram: icoAtaPda,
        data: dataPda,
        icoMint: ICO_MINT,
        admin : wallet.publicKey,
        icoAtaForAdmin: adminIcoAta,
        systemProgram: SystemProgram.programId,
        tokenProgram: TOKEN_PROGRAM_ID,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .rpc();

      alert("ICO ATA created successfully");
      await fetchIcoData();
    }catch (error) {
      console.log("Error initializing ICO:", error);
      alert(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const  despositIco = async () => {
    try {
      if (!amount || parseInt(amount) <= 0) {
        alert("Please enter a valid amount");
        return;
      }

      setLoading(true);
      const program = getProgram();
      if (!program) return;

      const [icoAtaPda] = await PublicKey.findProgramAddress(
        [ICO_MINT.toBuffer()],
        program.programId
      );

      const [dataPda] = await PublicKey.findProgramAddress(
        [Buffer.from("data"), wallet.publicKey.toBuffer()],
        program.programId
      );

      const adminIcoAta = await getAssociatedTokenAddress(
        ICO_MINT,
        wallet.publicKey
      );

      await program.methods
        .despositIcoAta(new BN(amount))
        .accounts({
        icoAtaForIcoProgram: icoAtaPda,
        data: dataPda,
        icoMint: ICO_MINT,
        admin : wallet.publicKey,
        icoAtaForAdmin: adminIcoAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

      alert(`Tokens deposited successfully!`);
      await fetchIcoData();
    }catch (error) {
      console.log("Error initializing ICO:", error);
      alert(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const  buyTokens = async () => {
    try {
      if (!amount || parseInt(amount) <= 0) {
        alert("Please enter a valid amount");
        return;
      }

      setLoading(true);
      const program = getProgram();
      if (!program) return;

      const solCost = parseInt(amount)* 0.001; 
      const balance = await connection.getBalance(wallet.publicKey);

      if (balance < solCost * 1e9 + 5000) {
        alert(`Insufficient balance. Need ${solCost.toFixed(3)} SOL plus fee`);
        return;
      }

      const [icoAtaPda, bump] = await PublicKey.findProgramAddress(
        [ICO_MINT.toBuffer()],
        program.programId
      );

      const [dataPda] = await PublicKey.findProgramAddress(
        [Buffer.from("data"), icoData.admin.toBuffer()],
        program.programId
      );

      const userIcoAta = await getAssociatedTokenAddress(
        ICO_MINT,
        wallet.publicKey
      );

      try{
        await getAccount(connection, userIcoAta);
      }catch (error) {
        const createAtaIx = createAssociatedTokenAccountInstruction(
          wallet.publicKey,
          userIcoAta,
          wallet.publicKey,
          ICO_MINT
        );

        const transaction = new Transaction().add(createAtaIx);
        await wallet.sendTransaction(transaction, connection);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }

      await program.methods
        .buyTokens(bump,new BN(amount))
        .accounts({
        icoAtaForIcoProgram: icoAtaPda,
        data: dataPda,
        icoMint: ICO_MINT,
        user : wallet.publicKey,
        admin : icoData.admin,
        icoAtaForUser: userIcoAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        SystemProgram: SystemProgram.programId,
      })
      .rpc();

      alert(`Successfully purchased ${amount} tokens!`);
      await fetchIcoData();
      await fetchUserTokenBalance();
    }catch (error) {
      console.log("Error buying:", error);
      alert(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchUserTokenBalance = async () => {
    try {
      if(!wallet.connected) return;

      const userAta = await getAssociatedTokenAddress(
        ICO_MINT,
        wallet.publicKey
      );

      try {
        const tokenAccount = await getAccount(connection, userAta);
        setUserTokenBalance(tokenAccount.amount.toString());
      }catch (error) {
        console.log(error);
        setUserTokenBalance("0");

      }
    } catch (error) {
      console.log("Error fetching token balance:", error);
      setUserTokenBalance("0");
    }
  };

  return (
    <div>
      <NavBar/>
      <main>
        <HeroSection
          wallet={wallet}
          isAdmin={isAdmin}
          loading={loading}
          icoData={icoData}
          amount={amount}
          userSolBalance={userSolBalance}
          userTokenBalance={userTokenBalance}
          setAmount={setAmount}
          createIcoAta={createIcoAta}
          despositIco={despositIco}
          buyTokens={buyTokens}
        />
      </main>
    </div>
  );
}
