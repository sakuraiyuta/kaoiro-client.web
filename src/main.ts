import { mount } from "svelte";
import { App } from "./app.svelte";
import Root from "./ui/Root.svelte";
import "./ui/base.css";

const app = new App();
app.start();
mount(Root, { target: document.getElementById("app")!, props: { app } });
