import { mount } from "svelte";
import { CookieApp } from "./cookie-app.svelte";
import CookieRoot from "./ui/CookieRoot.svelte";
import "./ui/base.css";

const app = new CookieApp();
app.start();
mount(CookieRoot, { target: document.getElementById("app")!, props: { app } });
